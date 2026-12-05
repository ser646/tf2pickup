const preferenceEndpoint = '/settings/discord-voice-preference'

function launchDiscord(mode: 'app' | 'browser', deepLink: string, browserUrl: string) {
  if (mode === 'app') {
    window.location.assign(deepLink)
    return
  }

  const browserWindow = window.open(browserUrl, '_blank')
  if (browserWindow) {
    browserWindow.opener = null
  } else {
    window.location.assign(browserUrl)
  }
}

document.addEventListener(
  'click',
  event => {
    const target = event.target
    if (!(target instanceof Element)) return

    const link = target.closest<HTMLAnchorElement>('[data-discord-voice-launch]')
    if (!link) return

    const deepLink = link.dataset['discordDeepLink']
    const browserUrl = link.href
    if (!deepLink || !browserUrl) return

    event.preventDefault()

    const preference = link.dataset['discordVoicePreference']
    if (preference === 'app' || preference === 'browser') {
      launchDiscord(preference, deepLink, browserUrl)
      return
    }

    const dialogId = link.dataset['discordVoiceDialog']
    const dialog = dialogId ? document.getElementById(dialogId) : null
    if (dialog instanceof HTMLDialogElement && !dialog.open) {
      dialog.showModal()
    }
  },
  true,
)

document.addEventListener('click', event => {
  const target = event.target
  if (!(target instanceof Element)) return

  const choice = target.closest<HTMLButtonElement>('[data-discord-voice-choice]')
  if (!choice) return

  const dialog = choice.closest<HTMLDialogElement>('[data-discord-voice-dialog]')
  const link = dialog?.previousElementSibling
  if (!dialog || !(link instanceof HTMLAnchorElement)) return

  const mode = choice.dataset['discordVoiceChoice']
  const deepLink = link.dataset['discordDeepLink']
  const browserUrl = link.href
  if ((mode !== 'app' && mode !== 'browser') || !deepLink || !browserUrl) return

  const remember = dialog.querySelector<HTMLInputElement>('[data-discord-voice-remember]')
  const shouldRemember = remember?.checked ?? false
  const browserWindow =
    shouldRemember && mode === 'browser' ? window.open('about:blank', '_blank') : null
  if (browserWindow) browserWindow.opener = null

  const open = () => {
    dialog.close()
    if (browserWindow) {
      browserWindow.location.replace(browserUrl)
    } else {
      launchDiscord(mode, deepLink, browserUrl)
    }
  }

  if (!shouldRemember) {
    open()
    return
  }

  choice.disabled = true
  void fetch(preferenceEndpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode }),
  })
    .catch(() => undefined)
    .finally(() => {
      choice.disabled = false
      open()
    })
})
