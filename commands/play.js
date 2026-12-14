const { play } = require("../modules/player");
const ytdl = require("ytdl-core");
const YouTubeAPI = require("simple-youtube-api");
const https = require("https");
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const { config, music } = require('../config')
const youtube = new YouTubeAPI(YOUTUBE_API_KEY);
const i18n = require("i18n");

i18n.setLocale(config.locale);

const videoPattern = /^(https?:\/\/)?(www\.)?(m\.)?(youtube\.com|youtu\.?be)\/.+$/gi;
const playlistPattern = /^.*(list=)([^#&?]*).*/gi;
const mobileScRegex = /^https?:\/\/(soundcloud\.app\.goo\.gl)\/(.*)$/;

function hasConnectAndSpeak(message, channel) {
  const permissions = channel.permissionsFor(message.client.user);
  if (!permissions.has("CONNECT")) {
    message.reply(i18n.__("play.missingPermissionConnect"));
    return false;
  }
  if (!permissions.has("SPEAK")) {
    message.reply(i18n.__("play.missingPermissionSpeak"));
    return false;
  }
  return true;
}

async function resolveSongFromVideo(message, url) {
  try {
    const songInfo = await ytdl.getInfo(url);
    return {
      title: songInfo.videoDetails.title,
      url: songInfo.videoDetails.video_url,
      duration: songInfo.videoDetails.lengthSeconds
    };
  } catch (error) {
    console.error(error);
    await message.reply(error.message).catch(console.error);
    return null;
  }
}

async function resolveSongFromSearch(message, search) {
  try {
    const results = await youtube.searchVideos(search, 1, { part: "snippet" });
    // PATCH 1 : avoid cases when there are nothing on the search results.
    if (results.length <= 0) {
      // No video results.
      message.reply(i18n.__mf("play.songNotFound")).catch(console.error);
      return null;
    }
    const songInfo = await ytdl.getInfo(results[0].url);
    return {
      title: songInfo.videoDetails.title,
      url: songInfo.videoDetails.video_url,
      duration: songInfo.videoDetails.lengthSeconds
    };
  } catch (error) {
    console.error(error);
    await message.reply(error.message).catch(console.error);
    return null;
  }
}

function followSoundcloudRedirect(message, url) {
  try {
    https.get(url, function (res) {
      if (res.statusCode === 302) {
        return message.client.commands.get("play").execute(message, [res.headers.location]);
      } else {
        return message.reply("No content could be found at that url.").catch(console.error);
      }
    });
  } catch (error) {
    console.error(error);
    return message.reply(error.message).catch(console.error);
  }
  return message.reply("Following url redirection...").catch(console.error);
}

async function joinAndPlay(message, channel, queueConstruct) {
  try {
    queueConstruct.connection = await channel.join();
    await queueConstruct.connection.voice.setSelfDeaf(true);
    play(queueConstruct.songs[0], message);
  } catch (error) {
    console.error(error);
    message.client.queue.delete(message.guild.id);
    await channel.leave();
    return message.channel.send(i18n.__('play.cantJoinChannel', {error: error})).catch(console.error);
  }
}

module.exports = {
  name: "play",
  cooldown: 3,
  aliases: ["p"],
  description: i18n.__("play.description"),
  async execute(message, args) {
    const { channel } = message.member.voice;

    const serverQueue = message.client.queue.get(message.guild.id);
    if (!channel) return message.reply(i18n.__("play.errorNotChannel")).catch(console.error);

    if (!args.length)
      return message
        .reply(i18n.__mf("play.usageReply", { prefix: message.client.prefix }))
        .catch(console.error);

    if (!hasConnectAndSpeak(message, channel)) return;

    const search = args.join(" ");
    const url = args[0];
    const urlValid = videoPattern.test(args[0]);

    // Start the playlist if playlist url was provided
    if (!videoPattern.test(args[0]) && playlistPattern.test(args[0])) {
      return message.client.commands.get("playlist").execute(message, args);
    }

    if (mobileScRegex.test(url)) {
      return followSoundcloudRedirect(message, url);
    }

    const queueConstruct = {
      textChannel: message.channel,
      channel,
      connection: null,
      songs: [],
      loop: false,
      volume: music.default_volume || 100,
      playing: true
    };

    let song = null;

    if (urlValid) {
      song = await resolveSongFromVideo(message, url);
    } else {
      song = await resolveSongFromSearch(message, search);
    }
    if (!song) return;

    if (serverQueue) {
      serverQueue.songs.push(song);
      return serverQueue.textChannel
        .send(i18n.__mf("play.queueAdded", { title: song.title, author: message.author }))
        .catch(console.error);
    }

    queueConstruct.songs.push(song);
    message.client.queue.set(message.guild.id, queueConstruct);

    return joinAndPlay(message, channel, queueConstruct);
  }
};
