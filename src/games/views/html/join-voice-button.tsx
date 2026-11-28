import { SlotStatus } from '../../../database/models/game-slot.model'
import { configuration } from '../../../configuration'
import { VoiceServerType } from '../../../shared/types/voice-server-type'
import type { GameModel } from '../../../database/models/game.model'
import { IconHeadset } from '../../../html/components/icons'
import { isVerificationEnabled } from '../../../mumble/is-verification-enabled'
import { players } from '../../../players'
import type { SteamId64 } from '../../../shared/types/steam-id-64'

export async function JoinVoiceButton(props: {
  game: Pick<GameModel, 'number' | 'state' | 'slots'>
  actor: SteamId64 | undefined
}) {
  return (
    <div class="contents" id={`game-${props.game.number}-join-voice-button`}>
      <JoinVoiceButtonContent {...props} />
    </div>
  )
}

async function JoinVoiceButtonContent(props: {
  game: Pick<GameModel, 'number' | 'state' | 'slots'>
  actor: SteamId64 | undefined
}) {
  if (!props.actor) {
    return <></>
  }

  const slot = getPlayerSlot(props.game, props.actor)
  if (!slot) {
    return <></>
  }

  if (!slot.voiceServerUrl) {
    return <></>
  }

  const [player, voiceServerType] = await Promise.all([
    players.bySteamId(props.actor, [
      'mumbleCertificate',
      'discordLink',
      'preferences.discordVoiceLaunchMode',
    ]),
    configuration.get('games.voice_server_type'),
  ])

  if (voiceServerType === VoiceServerType.discord && !player.discordLink) {
    return (
      <a
        href="/discord/link"
        class="button"
        data-umami-event="link-discord"
        data-umami-event-game-number={props.game.number}
      >
        <IconHeadset size={24} />
        link Discord
      </a>
    )
  }

  const isDiscord = voiceServerType === VoiceServerType.discord
  const needsVerification =
    voiceServerType === VoiceServerType.mumble &&
    !player.mumbleCertificate &&
    (await isVerificationEnabled())

  if (!isDiscord) {
    return (
      <>
        <a
          href={slot.voiceServerUrl}
          class="button"
          hx-boost="false"
          data-umami-event="join-voice"
          data-umami-event-game-number={props.game.number}
          data-umami-event-game-state={props.game.state}
        >
          <IconHeadset size={24} />
          join voice
        </a>
        {needsVerification && (
          <a
            href="/mumble"
            class="text-center text-sm underline"
            data-umami-event="mumble-verification-hint"
          >
            Mumble not verified, set up
          </a>
        )}
      </>
    )
  }

  const dialogId = `discord-voice-launch-${props.game.number}`
  return (
    <>
      <a
        href={slot.voiceServerUrl}
        data-discord-voice-launch
        data-discord-deep-link={toDiscordDeepLink(slot.voiceServerUrl)}
        data-discord-voice-preference={player.preferences.discordVoiceLaunchMode}
        data-discord-voice-dialog={dialogId}
        class="button"
        hx-boost="false"
        data-umami-event="join-voice"
        data-umami-event-game-number={props.game.number}
        data-umami-event-game-state={props.game.state}
      >
        <IconHeadset size={24} />
        join voice
      </a>
      <dialog
        id={dialogId}
        class="w-[440px] max-w-[calc(100vw-32px)] rounded-2xl bg-zinc-900 p-6 text-zinc-100 shadow-xl"
        data-discord-voice-dialog
      >
        <div class="flex flex-col gap-5">
          <h2 class="text-xl font-bold">Open Discord voice</h2>
          <p>Where would you like to open the voice channel?</p>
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
      {needsVerification && (
        <a
          href="/mumble"
          class="text-center text-sm underline"
          data-umami-event="mumble-verification-hint"
        >
          Mumble not verified, set up
        </a>
      )}
    </>
  )
}

export function toDiscordDeepLink(url: string): string {
  try {
    const parsedUrl = new URL(url)
    if (!['discord.com', 'discordapp.com'].includes(parsedUrl.hostname)) return url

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

function getPlayerSlot(game: Pick<GameModel, 'slots'>, actor?: SteamId64) {
  if (!actor) {
    return undefined
  }

  return game.slots
    .filter(slot => [SlotStatus.active, SlotStatus.waitingForSubstitute].includes(slot.status))
    .find(({ player }) => player === actor)
}
