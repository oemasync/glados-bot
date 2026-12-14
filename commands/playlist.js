const { MessageEmbed } = require("discord.js");
const { play } = require("../modules/player");
const YouTubeAPI = require("simple-youtube-api");
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const { config, music } = require('../config')
const youtube = new YouTubeAPI(YOUTUBE_API_KEY);
const i18n = require("i18n");

i18n.setLocale(config.locale);

function hasConnectAndSpeak(message, channel) {
  const permissions = channel.permissionsFor(message.client.user);
  if (!permissions.has("CONNECT")) {
    message.reply(i18n.__("playlist.missingPermissionConnect"));
    return false;
  }
  if (!permissions.has("SPEAK")) {
    message.reply(i18n.__("missingPermissionSpeak"));
    return false;
  }
  return true;
}

async function fetchPlaylistByUrl(message, url) {
  try {
    const playlist = await youtube.getPlaylist(url, { part: "snippet" });
    const videos = await playlist.getVideos(music.max_playlist_size || 10, { part: "snippet" });
    return { playlist, videos };
  } catch (error) {
    console.error(error);
    await message.reply(i18n.__("playlist.errorNotFoundPlaylist")).catch(console.error);
    return null;
  }
}

async function fetchPlaylistBySearch(message, search) {
  try {
    const results = await youtube.searchPlaylists(search, 1, { part: "snippet" });
    const playlist = results[0];
    const videos = await playlist.getVideos(music.max_playlist_size || 10, { part: "snippet" });
    return { playlist, videos };
  } catch (error) {
    console.error(error);
    await message.reply(error.message).catch(console.error);
    return null;
  }
}

function toSongs(videos) {
  return videos
    .filter((video) => video.title !== "Private video" && video.title !== "Deleted video")
    .map((video) => ({
      title: video.title,
      url: video.url,
      duration: video.durationSeconds
    }));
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
    return message.channel.send(i18n.__("play.cantJoinChannel", { error: error })).catch(console.error);
  }
}

module.exports = {
  name: "playlist",
  cooldown: 5,
  aliases: ["pl"],
  description: i18n.__("playlist.description"),
  async execute(message, args) {
    const { channel } = message.member.voice;
    const serverQueue = message.client.queue.get(message.guild.id);

    if (!args.length)
      return message
        .reply(i18n.__mf("playlist.usageReply", { prefix: message.client.prefix }))
        .catch(console.error);
    if (!channel) return message.reply(i18n.__("playlist.errorNotChannel")).catch(console.error);

    if (!hasConnectAndSpeak(message, channel)) return;

    if (serverQueue && channel !== message.guild.me.voice.channel)
      return message
        .reply(i18n.__mf("play.errorNotInSameChannel", { user: message.client.user }))
        .catch(console.error);

    const search = args.join(" ");
    const pattern = /^.*(youtu.be\/|list=)([^#&?]*).*/gi;
    const url = args[0];
    const urlValid = pattern.test(args[0]);

    const queueConstruct = {
      textChannel: message.channel,
      channel,
      connection: null,
      songs: [],
      loop: false,
      volume: music.default_volume || 100,
      playing: true
    };

    let fetched = null;
    if (urlValid) {
      fetched = await fetchPlaylistByUrl(message, url);
    } else {
      fetched = await fetchPlaylistBySearch(message, search);
    }
    if (!fetched) return;
    const { playlist, videos } = fetched;

    const newSongs = toSongs(videos);

    if (serverQueue) serverQueue.songs.push(...newSongs);
    else queueConstruct.songs.push(...newSongs);

    let playlistEmbed = new MessageEmbed()
      .setTitle(`${playlist.title}`)
      .setDescription(newSongs.map((song, index) => `${index + 1}. ${song.title}`))
      .setURL(playlist.url)
      .setColor("#F8AA2A")
      .setTimestamp();

    if (playlistEmbed.description.length >= 2048)
      playlistEmbed.description =
        playlistEmbed.description.substr(0, 2007) + i18n.__("playlist.playlistCharLimit");

    message.channel.send(i18n.__mf("playlist.startedPlaylist", { author: message.author }), playlistEmbed);

    if (!serverQueue) {
      message.client.queue.set(message.guild.id, queueConstruct);
      await joinAndPlay(message, channel, queueConstruct);
    }
  }
};
