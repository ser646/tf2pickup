import type { SteamId64 } from '../../../shared/types/steam-id-64'
import { players } from '../../../players'
import { configuration } from '../../../configuration'
import { discord } from '../../index'
import { IconBrandDiscord } from '../../../html/components/icons'
import { decryptLinkingCode } from '../../linking-code'
import { toDiscordDeepLink } from '../../deep-link'

export async function DiscordSettingsEntry(props: { steamId: SteamId64 }) {
  const player = await players.bySteamId(props.steamId, [
    'discordLink',
    'discordLinkCode.encryptedCode',
    'discordLinkCode.expiresAt',
    'preferences.discordVoiceLaunchMode',
  ])
  const codeExpiresAt = player.discordLinkCode?.expiresAt
  const generatedCode =
    player.discordLinkCode?.encryptedCode && codeExpiresAt && codeExpiresAt > new Date()
      ? decryptLinkingCode(player.discordLinkCode.encryptedCode)
      : undefined
  const configuredGuilds = (await configuration.get('discord.guilds')).filter(
    ({ voiceServer }) => voiceServer !== undefined,
  )
  const inviteLink = await configuration.get('misc.discord_invite_link')
  const voiceConfigured = configuredGuilds.length === 1 && !!discord.client?.isReady()
  const canGenerateLinkingCode = voiceConfigured && !!inviteLink
  const inviteDialogId = `discord-server-invite-launch-${props.steamId}`

  return (
    <div
      id="discord-settings-entry"
      class="flex flex-col gap-3"
      hx-target="this"
      hx-swap="outerHTML"
      {...(generatedCode && !player.discordLink
        ? { 'hx-get': '/discord/link/status', 'hx-trigger': 'every 3s' }
        : {})}
    >
      <div class="page-actions flex-row items-center gap-x-8! px-5">
        <p class="flex items-center gap-1 text-2xl font-bold">
          <IconBrandDiscord size={24} />
          Discord
        </p>
        {player.discordLink ? (
          <>
            <div class="flex-1">
              <p>Discord account linked</p>
              <p class="text-sm text-zinc-400" safe>
                Linked on {player.discordLink.linkedAt.toLocaleDateString()}
              </p>
            </div>
            <button class="button" data-variant="darker" hx-post="/discord/link/unlink">
              Unlink
            </button>
          </>
        ) : !voiceConfigured ? (
          <p class="flex-1 text-sm text-zinc-300">
            Discord match voice is not configured. Contact an administrator.
          </p>
        ) : !inviteLink ? (
          <p class="flex-1 text-sm text-zinc-300">
            The Discord server invite link has not been configured. Contact an administrator.
          </p>
        ) : generatedCode ? (
          <p class="flex-1">Finish linking your Discord account using the details below.</p>
        ) : (
          <>
            <p class="flex-1">
              Link your Discord account to access your team's private match voice channel.
            </p>
            <button class="button" data-variant="accent" hx-post="/discord/link">
              <IconBrandDiscord size={18} />
              Link Discord
            </button>
          </>
        )}
      </div>
      {!!generatedCode && !player.discordLink && canGenerateLinkingCode && (
        <div class="mx-5 rounded-lg border border-zinc-700 bg-zinc-900 p-4">
          <a
            class="button mb-4"
            data-variant="darker"
            href={inviteLink}
            data-discord-voice-launch
            data-discord-deep-link={toDiscordDeepLink(inviteLink)}
            data-discord-voice-preference={player.preferences.discordVoiceLaunchMode}
            data-discord-voice-dialog={inviteDialogId}
            hx-boost="false"
          >
            <IconBrandDiscord size={18} />
            Join Discord server
          </a>
          <dialog
            id={inviteDialogId}
            class="w-[440px] max-w-[calc(100vw-32px)] rounded-2xl bg-zinc-900 p-6 text-zinc-100 shadow-xl"
            data-discord-voice-dialog
          >
            <div class="flex flex-col gap-5">
              <h2 class="text-xl font-bold">Open Discord server</h2>
              <p>Where would you like to open the Discord server?</p>
              <div class="flex flex-wrap justify-end gap-3">
                <button type="button" class="button" data-discord-voice-choice="browser">
                  Open in browser
                </button>
                <button
                  type="button"
                  class="button"
                  data-variant="accent"
                  data-discord-voice-choice="app"
                >
                  Open in desktop app
                </button>
              </div>
              <label class="flex items-center gap-2 text-sm">
                <input type="checkbox" data-discord-voice-remember class="accent-crimson-600" />
                Remember my choice
              </label>
            </div>
          </dialog>
          <div class="mt-5 border-t border-zinc-700 pt-4">
            <p class="mb-2 font-semibold">Use this command in our Discord server:</p>
            <div class="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-700 bg-[#2b2d31] p-3">
              <code class="min-w-0 flex-1 break-all font-mono text-base text-white" safe>
                /link code:{generatedCode}
              </code>
              <button
                type="button"
                class="button group relative shrink-0 transition-all duration-150 ease-out hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.97] active:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 motion-reduce:transition-none"
                data-variant="darker"
                hx-ext="copy-to-clipboard"
                data-copy-to-clipboard={`/link code:${generatedCode}`}
                aria-label="Copy Discord linking command"
              >
                Copy command
                <span
                  role="status"
                  class="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max -translate-x-1/2 translate-y-1 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-[opacity,transform] duration-200 ease-out group-data-[copied]:translate-y-0 group-data-[copied]:opacity-100 motion-reduce:transition-none"
                >
                  Copied to clipboard!
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
