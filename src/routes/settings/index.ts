import { PlayerSettingsPage } from '../../players/views/html/player-settings.page'
import { z } from 'zod'
import { players } from '../../players'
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
        const rememberDiscordVoiceLaunchChoice =
          req.body.rememberDiscordVoiceLaunchChoice === 'true'

        await players.update(req.user!.player.steamId, {
          $set: {
            'preferences.soundVolume': req.body.soundVolume,
            ...(rememberDiscordVoiceLaunchChoice
              ? {
                  'preferences.discordVoiceLaunchMode':
                    req.body.discordVoiceLaunchMode ?? 'app',
                }
              : {}),
          },
          ...(!rememberDiscordVoiceLaunchChoice
            ? { $unset: { 'preferences.discordVoiceLaunchMode': 1 } }
            : {}),
        })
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
