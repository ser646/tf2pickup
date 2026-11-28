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

    // Keep the HTTPS channel in its own tab. The custom protocol is launched
    // from the original tab, so cancelling the app prompt cannot strand the
    // fallback tab on about:blank.
    const fallbackTab = window.open(fallbackUrl, '_blank')
    if (!fallbackTab) {
      window.location.assign(fallbackUrl)
      return
    }

    fallbackTab.opener = null
    window.location.assign(deepLink)
  },
  true,
)
