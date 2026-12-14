const axios = require('axios')
const { config, numbers, bars, embed } = require('./config')
const BASEURL = config.baseURL

function canModifyQueue(member) {
    const { channelID } = member.voice;
    const botChannel = member.guild.voice.channelID;

    if (channelID !== botChannel) {
        return;
    }
    return true;
}

function leadingZero(d) {
    if (d < 10) {
        return "0" + d;
    } else {
        return d;
    }
}

function print(msg, err) {
    const date = new Date();
    const h = leadingZero(date.getHours());
    const m = leadingZero(date.getMinutes());
    const s = leadingZero(date.getSeconds());

    console.log("[" + h + ":" + m + ":" + s + "]", msg);
    if (err) {
        console.log(err);
    }
}

function getList() {
    return axios
        .get(BASEURL + "/api/streamers/all")
        .then((res) => {
            return res.data
        })
        .catch((err) => console.log(err));
}

function addStreamer(name, status) {
    return axios
        .post(BASEURL + "/api/streamers/add", {
            name: name,
            status: status
        }).then(res => {
            console.log(res + " has been added.")
        })
}

function removeStreamer(name) {
    return axios
        .delete(BASEURL + "/api/streamers/remove/" + name)
        .then(res => {
            console.log(res + " has been removed.")
        })
}

function updateStreamer(name, status) {
    return axios
        .put(BASEURL + "/api/streamers/update/" + status, {
            name: name
        })
        .then(res => {
            console.log(res + " has been updated.")
        })
}

function getNumbers() {
    const x = []
    for (const key in numbers) {
        x.push(key)
    }
    return x
}

function msToTime(ms) {
    console.log(ms)
    const seconds = parseInt((ms / 1000) % 60)
    const minutes = parseInt((ms / (1000 * 60)) % 60)
    const hours = parseInt((ms / (1000 * 60 * 60)) % 24);
    
    console.log(minutes)

    if (hours > 0) {
        return hours + ' hours left.'
    } else if (hours <= 0 && minutes > 0) {
        return minutes + ' mins left'
    } else if (minutes <= 0 && seconds > 0) {
        return seconds + ' seconds left'
    } else {
      return 0 + ' seconds left'
    }
}

function getTimeLeft(timer, embedMessage, msg, pollEmbed, removeReactions) {
    let tick = timer
    const tock = setInterval(() => {
        tick = tick - 5000
        embedMessage.edit(pollEmbed.setFooter(embed.footer + '  •  ' + msToTime(tick), embed.thumbnail))
        if (tick < 1) {
            clearInterval(tock);
            removeReactions(embedMessage, msg, timer)
        }
        console.log(msToTime(tick))
        return msToTime(tick)
    }, 5000);
}

function progressBar(value, total) {
   const x = ((value/total) * 100) / 2.2
   const y = bars['1']
   const z = y.repeat(x)
   console.log(x)
   return z
}

module.exports = {
    leadingZero,
    print,
    getList,
    addStreamer,
    removeStreamer,
    updateStreamer,
    canModifyQueue,
    getNumbers,
    msToTime,
    getTimeLeft,
    progressBar
}