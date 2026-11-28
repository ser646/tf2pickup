import { PlayerSettingsPage } from '../../players/views/html/player-settings.page'
import { z } from 'zod'
import { players } from '../../players'
import type { PlayerPreferences } from '../../database/models/player.model'
import { routes } from '../../utils/routes'

const discordVoiceLaunchMode = z.enum(['app', 'browser'])

// eslint-disable-next-line @typescript-eslint/require-await
export default routes(async app => {
  app
    .get(
      '/',
      {
        config: {
          authenticate: true,
        },
      },
      async (_req, reply) => {
        await reply.status(200).html(PlayerSettingsPage())
      },
    )
    .post(
      '/',
      {
        config: {
          authenticate: true,
        },
        schema: {
          body: z.object({
            soundVolume: z.coerce.number().min(0).max(1),
            discordVoiceLaunchMode: discordVoiceLaunchMode.optional(),
            rememberDiscordVoiceLaunchChoice: z.enum(['true']).optional(),
          }),
        },
      },
      async (req, reply) => {
        const player = await players.bySteamId(req.user!.player.steamId, ['steamId'])
        const preferences: PlayerPreferences = {
          soundVolume: req.body.soundVolume,
        }
        if (req.body.rememberDiscordVoiceLaunchChoice) {
          preferences.discordVoiceLaunchMode = req.body.discordVoiceLaunchMode ?? 'app'
          await players.update(player.steamId, { $set: { preferences } })
        } else {
          await players.update(player.steamId, {
            $set: { 'preferences.soundVolume': req.body.soundVolume },
            $unset: { 'preferences.discordVoiceLaunchMode': 1 },
          })
        }
        req.flash('success', 'Settings saved')
        await reply.redirect('/settings')
      },
    )
    .post(
      '/discord-voice-preference',
      {
        config: {
          authenticate: true,
        },
        schema: {
          body: z.object({
            mode: discordVoiceLaunchMode,
          }),
        },
      },
      async (req, reply) => {
        await players.update(req.user!.player.steamId, {
          $set: { 'preferences.discordVoiceLaunchMode': req.body.mode },
        })
        await reply.status(204).send()
      },
    )
})
