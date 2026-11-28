import { secondsToMilliseconds } from 'date-fns'

document.addEventListener(
  'click',
  event => {
    const target = event.target
    if (!(target instanceof Element)) {
      return
    }

    const link = target.closest<HTMLAnchorElement>('[data-discord-deep-link]')
    if (!link) {
      return
    }

    const deepLink = link.dataset.discordDeepLink
    const fallbackUrl = link.href
    if (!deepLink || !fallbackUrl) {
      return
    }

    event.preventDefault()

    // Open a tab synchronously to avoid popup blockers. If the desktop app
    // accepts the protocol, the browser loses focus; otherwise fall back to web.
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      window.location.assign(fallbackUrl)
      return
    }

    tab.opener = null
    tab.location.href = deepLink

    window.setTimeout(() => {
      if (!document.hidden && !tab.closed) {
        tab.location.href = fallbackUrl
      }
    }, secondsToMilliseconds(1.5))
  },
  true,
)
