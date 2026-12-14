const ytdl = require("ytdl-core-discord");
const scdl = require("soundcloud-downloader").default;
const { config, music } = require('../config')
const { canModifyQueue } = require('../scripts')
const i18n = require("i18n");
i18n.setLocale(config.locale);

function handleSkip({ queue, collector }, reaction, user, member) {
  queue.playing = true;
  reaction.users.remove(user).catch(console.error);
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.connection.dispatcher.end();
  queue.textChannel.send(i18n.__mf("play.skipSong", { author: user })).catch(console.error);
  collector.stop();
}

function handlePauseResume({ queue }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.playing = !queue.playing;
  if (queue.playing) {
    queue.connection.dispatcher.resume();
    queue.textChannel.send(i18n.__mf("play.resumeSong", { author: user })).catch(console.error);
  } else {
    queue.connection.dispatcher.pause(true);
    queue.textChannel.send(i18n.__mf("play.pauseSong", { author: user })).catch(console.error);
  }
}

function handleMute({ queue }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  if (queue.volume <= 0) {
    queue.volume = 100;
    queue.connection.dispatcher.setVolumeLogarithmic(queue.volume / 100);
    queue.textChannel.send(i18n.__mf("play.unmutedSong", { author: user })).catch(console.error);
  } else {
    queue.volume = 0;
    queue.connection.dispatcher.setVolumeLogarithmic(0);
    queue.textChannel.send(i18n.__mf("play.mutedSong", { author: user })).catch(console.error);
  }
}

function handleVolumeDown({ queue }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (queue.volume === 0) return;
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.volume = queue.volume - 10 <= 0 ? 0 : queue.volume - 10;
  queue.connection.dispatcher.setVolumeLogarithmic(queue.volume / 100);
  queue.textChannel
    .send(i18n.__mf("play.decreasedVolume", { author: user, volume: queue.volume }))
    .catch(console.error);
}

function handleVolumeUp({ queue }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (queue.volume === 100) return;
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.volume = queue.volume + 10 >= 100 ? 100 : queue.volume + 10;
  queue.connection.dispatcher.setVolumeLogarithmic(queue.volume / 100);
  queue.textChannel
    .send(i18n.__mf("play.increasedVolume", { author: user, volume: queue.volume }))
    .catch(console.error);
}

function handleLoop({ queue }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.loop = !queue.loop;
  queue.textChannel
    .send(
      i18n.__mf("play.loopSong", {
        author: user,
        loop: queue.loop ? i18n.__("common.on") : i18n.__("common.off")
      })
    )
    .catch(console.error);
}

function handleStop({ queue, collector }, reaction, user, member) {
  reaction.users.remove(user).catch(console.error);
  if (!canModifyQueue(member)) return i18n.__("common.errorNotChannel");
  queue.songs = [];
  queue.textChannel.send(i18n.__mf("play.stopSong", { author: user })).catch(console.error);
  try {
    queue.connection.dispatcher.end();
  } catch (error) {
    console.error(error);
    queue.connection.disconnect();
  }
  collector.stop();
}

const reactionHandlers = {
  "⏭": handleSkip,
  "⏯": handlePauseResume,
  "🔇": handleMute,
  "🔉": handleVolumeDown,
  "🔊": handleVolumeUp,
  "🔁": handleLoop,
  "⏹": handleStop
};

function handleCollect(ctx, reaction, user) {
  if (!ctx.queue) return;
  const member = ctx.message.guild.member(user);
  const handler = reactionHandlers[reaction.emoji.name];
  if (handler) return handler(ctx, reaction, user, member);
  reaction.users.remove(user).catch(console.error);
}

module.exports = {
  async play(song, message) {
    const SOUNDCLOUD_CLIENT_ID = process.env.SOUNDCLOUD_CLIENT_ID;

    const PRUNING = music.PRUNING;

    const queue = message.client.queue.get(message.guild.id);

    if (!song) {
      setTimeout(function () {
        if (queue.connection.dispatcher && message.guild.me.voice.channel) return;
        queue.channel.leave();
        queue.textChannel.send(i18n.__("play.leaveChannel"));
      }, music.stay_time * 1000);
      queue.textChannel.send(i18n.__("play.queueEnded")).catch(console.error);
      return message.client.queue.delete(message.guild.id);
    }

    let stream = null;
    let streamType = song.url.includes("youtube.com") ? "opus" : "ogg/opus";

    try {
      if (song.url.includes("youtube.com")) {
        stream = await ytdl(song.url, { highWaterMark: 1 << 25 });
      } else if (song.url.includes("soundcloud.com")) {
        try {
          stream = await scdl.downloadFormat(song.url, scdl.FORMATS.OPUS, SOUNDCLOUD_CLIENT_ID);
        } catch (error) {
          console.error(error);
          stream = await scdl.downloadFormat(song.url, scdl.FORMATS.MP3, SOUNDCLOUD_CLIENT_ID);
          streamType = "unknown";
        }
      }
    } catch (error) {
      if (queue) {
        queue.songs.shift();
        module.exports.play(queue.songs[0], message);
      }

      console.error(error);
      return message.channel.send(
        i18n.__mf("play.queueError", { error: error.message ? error.message : error })
      );
    }

    queue.connection.on("disconnect", () => message.client.queue.delete(message.guild.id));

    let collector;
    const dispatcher = queue.connection
      .play(stream, { type: streamType })
      .on("finish", () => {
        if (collector && !collector.ended) collector.stop();

        if (queue.loop) {
          // if loop is on, push the song back at the end of the queue
          // so it can repeat endlessly
          let lastSong = queue.songs.shift();
          queue.songs.push(lastSong);
          module.exports.play(queue.songs[0], message);
        } else {
          // Recursively play the next song
          queue.songs.shift();
          module.exports.play(queue.songs[0], message);
        }
      })
      .on("error", (err) => {
        console.error(err);
        queue.songs.shift();
        module.exports.play(queue.songs[0], message);
      });
    dispatcher.setVolumeLogarithmic(queue.volume / 100);

    let playingMessage;
    try {
      playingMessage = await queue.textChannel.send(
        i18n.__mf("play.startedPlaying", { title: song.title, url: song.url })
      );
      await playingMessage.react("⏭");
      await playingMessage.react("⏯");
      await playingMessage.react("🔇");
      await playingMessage.react("🔉");
      await playingMessage.react("🔊");
      await playingMessage.react("🔁");
      await playingMessage.react("⏹");
    } catch (error) {
      console.error(error);
      return;
    }

    const filter = (reaction, user) => user.id !== message.client.user.id;
    collector = playingMessage.createReactionCollector(filter, {
      time: song.duration > 0 ? song.duration * 1000 : 600000
    });

    const ctx = { queue, message, collector };
    collector.on("collect", (reaction, user) => handleCollect(ctx, reaction, user));

    collector.on("end", () => {
      playingMessage.reactions.removeAll().catch(console.error);
      if (PRUNING && playingMessage && !playingMessage.deleted) {
        playingMessage.delete({ timeout: 3000 }).catch(console.error);
      }
    });
  }
};
