export function toDiscordDeepLink(url: string): string {
  try {
    const parsedUrl = new URL(url)
    if (!['discord.com', 'discordapp.com', 'discord.gg'].includes(parsedUrl.hostname)) return url

    const segments = parsedUrl.pathname.split('/').filter(Boolean)

    if (parsedUrl.hostname === 'discord.gg') {
      const inviteCode = segments[0]
      return inviteCode ? `discord://-/invite/${inviteCode}` : url
    }

    const [resource, guildId, channelId] = segments
    if (resource === 'invite' && guildId) {
      return `discord://-/invite/${guildId}`
    }

    if (resource !== 'channels' || !guildId || !channelId) return url

    return `discord://-/channels/${guildId}/${channelId}`
  } catch {
    return url
  }
}
