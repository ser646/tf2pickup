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

    // Reserve a tab while the click still has user activation. It stays blank
    // until we know the desktop app did not take over, then becomes the web
    // fallback. This avoids navigating the fallback tab to the custom scheme.
    const fallbackTab = window.open('about:blank', '_blank')
    if (!fallbackTab) {
      window.location.assign(fallbackUrl)
      return
    }

    fallbackTab.opener = null

    let appWasOpened = false
    const markAppOpened = () => {
      if (document.visibilityState === 'hidden') {
        appWasOpened = true
      }
    }

    document.addEventListener('visibilitychange', markAppOpened)

    // Start the app prompt from the original tab first.
    window.location.assign(deepLink)

    // If the user cancels the prompt, or the app is not installed, the
    // original page remains visible and the reserved tab opens Discord Web.
    window.setTimeout(() => {
      document.removeEventListener('visibilitychange', markAppOpened)

      if (appWasOpened || fallbackTab.closed) {
        fallbackTab.close()
        return
      }

      fallbackTab.location.replace(fallbackUrl)
    }, 1500)
  },
  true,
)
