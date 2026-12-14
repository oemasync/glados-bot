const { MessageEmbed } = require("discord.js");
const { config } = require('../config')
const i18n = require("i18n");

i18n.setLocale(config.locale);

module.exports = {
  name: "help",
  aliases: ["h"],
  description: i18n.__("help.description"),
  execute(message) {
    let commands = message.client.commands.array();

    let helpEmbed = new MessageEmbed()
      .setTitle(i18n.__mf("help.embedTitle", { botname: message.client.user.username }))
      .setDescription(i18n.__("help.embedDescription"))
      .setColor("#F8AA2A");

    commands.forEach((cmd) => {
      const aliasText = cmd.aliases ? `(${cmd.aliases})` : "";
      const fieldName = `**${message.client.prefix}${cmd.name} ${aliasText}**`;
      helpEmbed.addField(fieldName, `${cmd.description}`, true);
    });

    helpEmbed.setTimestamp();

    return message.channel.send(helpEmbed).catch(console.error);
  }
};
