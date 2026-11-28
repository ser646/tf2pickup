import { ChannelType } from 'discord.js'
import { collections } from '../../database/collections'
import { GameState } from '../../database/models/game.model'
import { SlotStatus } from '../../database/models/game-slot.model'
import { configuration } from '../../configuration'
import { logger } from '../../logger'
import { VoiceServerType } from '../../shared/types/voice-server-type'
import { discord } from '../index'
import { voiceSeatingStates } from './voice-seating'

const pendingLobbyMoves = new Map<string, { channelId: string; expiresAt: number }>()

export function shouldSkipLobbySeating(userId: string, channelId: string): boolean {
  const pending = pendingLobbyMoves.get(userId)
  if (!pending) return false

  if (pending.expiresAt <= Date.now()) {
    pendingLobbyMoves.delete(userId)
    return false
  }
  if (pending.channelId !== channelId) return false

  pendingLobbyMoves.delete(userId)
  return true
}

export async function handleDeletedMatchVoiceChannel(
  guildId: string,
  deletedChannelId: string,
): Promise<void> {
  if ((await configuration.get('games.voice_server_type')) !== VoiceServerType.discord) {
    return
  }

  const affectedGames = await collections.games
    .find({
      state: { $in: voiceSeatingStates },
      'discordVoiceChannels.guildId': guildId,
      $or: [
        { 'discordVoiceChannels.blu': deletedChannelId },
        { 'discordVoiceChannels.red': deletedChannelId },
      ],
    })
    .toArray()

  if (affectedGames.length === 0) return

  const client = discord.client
  if (!client?.isReady()) return

  const guild = await client.guilds.fetch(guildId)
  for (const game of affectedGames) {
    const latest = await collections.games.findOne({ number: game.number })
    const channels = latest?.discordVoiceChannels
    if (
      !latest ||
      !voiceSeatingStates.includes(latest.state as (typeof voiceSeatingStates)[number]) ||
      !channels ||
      channels.guildId !== guildId ||
      (channels.blu !== deletedChannelId && channels.red !== deletedChannelId)
    ) {
      continue
    }

    const lobby = await guild.channels.fetch(channels.lobbyChannelId)
    if (lobby?.type !== ChannelType.GuildVoice) {
      logger.warn(
        { gameNumber: latest.number, lobbyChannelId: channels.lobbyChannelId },
        'cannot return players to the missing Discord match lobby',
      )
      continue
    }

    const activeSlots = latest.slots.filter(({ status }) =>
      [SlotStatus.active, SlotStatus.waitingForSubstitute].includes(status),
    )
    const linkedPlayers = await collections.players
      .find(
        {
          steamId: { $in: activeSlots.map(({ player }) => player) },
          'discordLink.userId': { $exists: true },
        },
        { projection: { steamId: 1, 'discordLink.userId': 1 } },
      )
      .toArray()
    const userIds = [
      ...new Set(
        linkedPlayers
          .map(player => player.discordLink?.userId)
          .filter((id): id is string => !!id),
      ),
    ]

    await Promise.all(
      userIds.map(async userId => {
        try {
          const member = await guild.members.fetch(userId)
          if (member.voice.channelId && member.voice.channelId !== lobby.id) {
            pendingLobbyMoves.set(userId, {
              channelId: lobby.id,
              expiresAt: Date.now() + 15_000,
            })
            try {
              await member.voice.setChannel(
                lobby,
                `Return player to LOBBY after match voice channel ${deletedChannelId} was deleted`,
              )
            } catch (error) {
              pendingLobbyMoves.delete(userId)
              throw error
            }
          }
        } catch (error) {
          logger.warn(
            { error, gameNumber: latest.number, userId, lobbyChannelId: lobby.id },
            'failed to return player to Discord lobby after match channel deletion',
          )
        }
      }),
    )

    logger.info(
      {
        gameNumber: latest.number,
        deletedChannelId,
        lobbyChannelId: lobby.id,
        playerCount: userIds.length,
      },
      'returned match players to Discord lobby after a team voice channel was deleted',
    )
  }
}
