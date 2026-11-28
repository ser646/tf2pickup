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

    // Start from the web URL in a new tab. If the user cancels the desktop
    // app prompt, the browser remains on the Discord web channel.
    const tab = window.open(fallbackUrl, '_blank')
    if (!tab) {
      window.location.assign(fallbackUrl)
      return
    }

    tab.opener = null
    tab.location.href = deepLink
  },
  true,
)
