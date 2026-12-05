import { Layout } from '../../../html/layout'
import { NavigationBar } from '../../../html/components/navigation-bar'
import { Page } from '../../../html/components/page'
import { IconVolume } from '../../../html/components/icons'
import { makeTitle } from '../../../html/make-title'
import { TwitchTvSettingsEntry } from '../../../twitch-tv/views/html/twitch-tv-settings-entry'
import { Footer } from '../../../html/components/footer'
import { requestContext } from '@fastify/request-context'
import { MumbleSettingsEntry } from '../../../mumble/views/html/mumble-settings-entry'
import { isVerificationEnabled } from '../../../mumble/is-verification-enabled'
import { DiscordSettingsEntry } from '../../../discord/views/html/discord-settings-entry'

export async function PlayerSettingsPage() {
  const user = requestContext.get('user')!
  const soundVolume = user.player.preferences.soundVolume ?? 1
  const discordVoiceLaunchMode = user.player.preferences.discordVoiceLaunchMode

  return (
    <Layout title={makeTitle('Settings')}>
      <NavigationBar wide />
      <Page>
        <div class="page-wide">
          <h1 class="page-title">Settings</h1>

          <form action="" method="post" class="page-panel mt-12 flex flex-col gap-3">
            <h2 class="text-2xl leading-[1.5] font-bold">Preferences</h2>

            <div class="flex flex-col gap-3">
              <label for="notification-sound-volume">Notification sound volume:</label>
              <div class="flex flex-row items-center gap-2">
                <IconVolume />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={soundVolume.toString()}
                  id="notification-sound-volume"
                  name="soundVolume"
                  class="accent-crimson-600 w-[357px] max-w-full"
                ></input>
              </div>
            </div>

            <div class="flex flex-col gap-3">
              <label for="discord-voice-launch-mode">Open Discord voice in:</label>
              <select
                id="discord-voice-launch-mode"
                name="discordVoiceLaunchMode"
                class="input max-w-sm"
              >
                <option value="app" selected={discordVoiceLaunchMode !== 'browser'}>
                  Desktop app
                </option>
                <option value="browser" selected={discordVoiceLaunchMode === 'browser'}>
                  Web browser
                </option>
              </select>
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="rememberDiscordVoiceLaunchChoice"
                  value="true"
                  checked={!!discordVoiceLaunchMode}
                  class="accent-crimson-600"
                />
                Remember my choice
              </label>
              <p class="text-sm text-zinc-400">
                When disabled, you will be asked where to open Discord each time you join voice.
              </p>
            </div>

            <div class="page-actions mt-3">
              <button
                type="submit"
                class="button"
                data-variant="accent"
                data-umami-event="save-settings"
              >
                Save
              </button>
            </div>
          </form>

          <div class="page-panel mt-6 flex flex-col gap-6">
            <h2 class="text-2xl leading-[1.5] font-bold">Integrations</h2>

            <TwitchTvSettingsEntry player={user.player} />
            {(await isVerificationEnabled()) && (
              <MumbleSettingsEntry steamId={user.player.steamId} />
            )}
            <DiscordSettingsEntry steamId={user.player.steamId} />
          </div>
        </div>
      </Page>
      <Footer />
    </Layout>
  )
}
