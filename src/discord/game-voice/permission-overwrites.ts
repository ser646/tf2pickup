import { OverwriteType, PermissionFlagsBits, type OverwriteResolvable } from 'discord.js'

const channelPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.Connect,
  PermissionFlagsBits.MoveMembers,
  PermissionFlagsBits.ManageChannels,
]

const playerPermissions = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect]

/**
 * Build permission overwrites for a match voice channel.
 * Assigned players can view and connect; opposing players can view but cannot connect.
 * Former occupants can be temporarily denied while they are moved back to LOBBY.
 */
export function buildPrivateVoiceChannelOverwrites(
  guildId: string,
  botUserId: string,
  allowedUserIds: readonly string[],
  visibleOnlyUserIds: readonly string[] = [],
  temporarilyDeniedUserIds: readonly string[] = [],
): OverwriteResolvable[] {
  const allowedUsers = new Set(allowedUserIds)
  const visibleOnlyUsers = new Set(visibleOnlyUserIds)
  const deniedUsers = new Set(temporarilyDeniedUserIds)

  const overwrites: OverwriteResolvable[] = [
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: channelPermissions,
    },
    {
      id: botUserId,
      type: OverwriteType.Member,
      allow: channelPermissions,
    },
    ...[...allowedUsers]
      .filter(userId => userId !== botUserId)
      .map((userId): OverwriteResolvable => ({
        id: userId,
        type: OverwriteType.Member,
        allow: playerPermissions,
      })),
    ...[...visibleOnlyUsers]
      .filter(
        userId =>
          userId !== botUserId && !allowedUsers.has(userId) && !deniedUsers.has(userId),
      )
      .map((userId): OverwriteResolvable => ({
        id: userId,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel],
        deny: [PermissionFlagsBits.Connect],
      })),
    ...[...deniedUsers]
      .filter(
        userId =>
          userId !== botUserId && !allowedUsers.has(userId) && !visibleOnlyUsers.has(userId),
      )
      .map((userId): OverwriteResolvable => ({
        id: userId,
        type: OverwriteType.Member,
        deny: playerPermissions,
      })),
  ]

  if (overwrites.length > 100) {
    throw new Error(
      'Too many linked players or stale member permissions to create private match voice channels ' +
        '(Discord allows at most 100 permission overwrites per channel)',
    )
  }

  return overwrites
}
