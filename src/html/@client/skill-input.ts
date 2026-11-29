import { onLoadWithAttr } from './on-load-with-attr.js'

// Tells how many skills in the form differ from the saved ones.
function updateUnsaved(form: HTMLFormElement | null) {
  const output = form?.querySelector('[data-skill-unsaved]')
  if (!form || !output) return

  const count = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="number"]')).filter(
    input => input.value !== input.defaultValue,
  ).length
  output.textContent =
    count === 0 ? '' : `${count} unsaved skill ${count === 1 ? 'change' : 'changes'}`
}

function initSkillSpinner(spinner: HTMLElement) {
  const input = spinner.querySelector<HTMLInputElement>('input[type="number"]')
  const display = spinner.querySelector<HTMLElement>('.skill-spinner-display')
  if (!input || !display) return

  const step = parseFloat(input.step) || 1

  const nonNullDisplay = display
  const nonNullInput = input

  function updateDisplay() {
    nonNullDisplay.textContent = String(parseFloat(nonNullInput.value) || 0)
    updateUnsaved(spinner.closest('form'))
  }

  spinner
    .querySelector<HTMLButtonElement>('[data-action="decrement"]')
    ?.addEventListener('click', () => {
      input.value = String((parseFloat(input.value) || 0) - step)
      updateDisplay()
    })

  spinner
    .querySelector<HTMLButtonElement>('[data-action="increment"]')
    ?.addEventListener('click', () => {
      input.value = String((parseFloat(input.value) || 0) + step)
      updateDisplay()
    })
}

onLoadWithAttr('data-skill-spinner', initSkillSpinner)

function initSkillOnboardingDialog(element: HTMLElement) {
  if (!(element instanceof HTMLDialogElement)) return
  if (!element.open) element.showModal()

  const form = element.querySelector<HTMLFormElement>('[data-skill-form]')
  if (!form || form.dataset['skillValidationInitialized'] === 'true') return
  form.dataset['skillValidationInitialized'] = 'true'

  form.addEventListener('submit', event => {
    const fieldsets = Array.from(
      form.querySelectorAll<HTMLFieldSetElement>('[data-skill-fieldset]'),
    )
    const missing = fieldsets.filter(
      fieldset => !fieldset.querySelector('input[type="radio"]:checked'),
    )

    const summary = form.querySelector('[data-skill-validation-summary]')
    if (summary) summary.classList.toggle('hidden', missing.length === 0)

    for (const fieldset of fieldsets) {
      const error = fieldset.querySelector('[data-skill-error]')
      if (error) error.classList.toggle('hidden', !missing.includes(fieldset))
      fieldset.classList.toggle('border-red-500', missing.includes(fieldset))
    }

    if (missing.length > 0) {
      event.preventDefault()
      missing[0]?.focus()
      missing[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })

  form.addEventListener('change', event => {
    const input = event.target
    if (!(input instanceof HTMLInputElement) || input.type !== 'radio') return
    const fieldset = input.closest<HTMLFieldSetElement>('[data-skill-fieldset]')
    if (!fieldset) return
    const error = fieldset.querySelector('[data-skill-error]')
    if (error) error.classList.add('hidden')
    fieldset.classList.remove('border-red-500')

    const missing = Array.from(
      form.querySelectorAll<HTMLFieldSetElement>('[data-skill-fieldset]'),
    ).some(group => !group.querySelector('input[type="radio"]:checked'))
    const summary = form.querySelector('[data-skill-validation-summary]')
    if (summary) summary.classList.toggle('hidden', !missing)
  })
}

onLoadWithAttr('data-skill-onboarding-dialog', initSkillOnboardingDialog)
