import { collections } from '../../../database/collections'
import { Gamemode } from '../../../shared/types/gamemode'
import type { User } from '../../../auth/types/user'
import { gamemodeConfigs } from '../../../gamemodes/configs'
import { Tf2ClassName } from '../../../shared/types/tf2-class-name'
import { getVerifiedSkillMaxLevel } from '../../get-verified-skill-max-level'

const classLabels: Record<Tf2ClassName, string> = {
  [Tf2ClassName.scout]: 'Scout',
  [Tf2ClassName.soldier]: 'Soldier',
  [Tf2ClassName.pyro]: 'Pyro',
  [Tf2ClassName.demoman]: 'Demoman',
  [Tf2ClassName.heavy]: 'Heavy',
  [Tf2ClassName.engineer]: 'Engineer',
  [Tf2ClassName.medic]: 'Medic',
  [Tf2ClassName.sniper]: 'Sniper',
  [Tf2ClassName.spy]: 'Spy',
}

const skillLevels = [
  {
    value: 1,
    label: 'Newbie',
    description:
      'You are new to this class in competitive 6v6. You are still learning its role, core responsibilities and common situations.',
    color:
      'border-green-500/50 bg-green-500/15 text-green-300 peer-checked:border-green-400 peer-checked:bg-green-600 peer-checked:text-white',
  },
  {
    value: 2,
    label: 'Beginner',
    description:
      'You know the class basics and 6v6 rules, but are still learning positioning, rotations and teamplay. Roughly comparable to an entry-level league player (Open).',
    color:
      'border-blue-500/50 bg-blue-500/15 text-blue-300 peer-checked:border-blue-400 peer-checked:bg-blue-600 peer-checked:text-white',
  },
  {
    value: 3,
    label: 'Familiar',
    description:
      'You have some pickup or scrim experience. You understand your role, basic rotations, positioning and communication. Roughly in the lower-to-mid league range.',
    color:
      'border-yellow-500/50 bg-yellow-500/15 text-yellow-300 peer-checked:border-yellow-400 peer-checked:bg-yellow-600 peer-checked:text-white',
  },
  {
    value: 4,
    label: 'Experienced',
    description:
      'You have solid 6v6 match experience and make reliable decisions under pressure. You understand game pace, rotations and coordinated teamplay. Roughly around High / Division 1–2.',
    color:
      'border-orange-500/50 bg-orange-500/15 text-orange-300 peer-checked:border-orange-400 peer-checked:bg-orange-600 peer-checked:text-white',
  },
  {
    value: 5,
    label: 'Advanced',
    description:
      'You have extensive high-level 6v6 experience, strong gamesense and consistently effective decision-making. Roughly around Premiership level.',
    color:
      'border-red-500/50 bg-red-500/15 text-red-300 peer-checked:border-red-400 peer-checked:bg-red-600 peer-checked:text-white',
  },
] as const

export async function SkillOnboardingDialog(props: {
  actor?: User | undefined
  verificationError?: 'profile-not-linked' | 'unavailable'
}) {
  const actor = props.actor
  if (!actor) return <></>

  const player = await collections.players.findOne(
    { steamId: actor.player.steamId },
    {
      projection: {
        hasAcceptedRules: 1,
        skill: 1,
        skillOnboardingCompletedAt: 1,
        etf2lSkillVerification: 1,
      },
    },
  )

  if (
    !player?.hasAcceptedRules ||
    player.skillOnboardingCompletedAt ||
    player.skill?.[Gamemode.sixes]
  ) {
    return <></>
  }

  const verification =
    player.etf2lSkillVerification?.apiVersion === 2 &&
    player.etf2lSkillVerification.verificationVersion === 4
      ? player.etf2lSkillVerification
      : undefined
  const maxLevel = getVerifiedSkillMaxLevel(verification)
  const verificationPending = !verification && !props.verificationError
  const classes = gamemodeConfigs[Gamemode.sixes].classes
  const id = 'skill-onboarding-dialog'

  return (
    <>
      <dialog
        id={id}
        class="m-auto max-h-[calc(100vh-48px)] w-[min(100%-32px,720px)] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-950 p-6 text-zinc-100 shadow-2xl backdrop:bg-black/75"
        aria-labelledby="skill-onboarding-title"
      >
        <div class="flex flex-col gap-5">
          <div>
            <h2 id="skill-onboarding-title" class="text-2xl font-bold">
              Choose your 6v6 class skills
            </h2>
            <p class="mt-2 text-sm text-zinc-300">
              Pick one simple tag for each class. Choose <strong>Newbie</strong> only if you are new
              to playing that class in competitive 6v6.
            </p>
          </div>

          {verification ? (
            <p class="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm" role="status">
              {maxLevel >= 5
                ? 'ETF2L verified: Premiership history found. Levels 1–5 are unlocked for every class.'
                : maxLevel >= 4
                  ? 'ETF2L verified: High / Division 1–2 history found. Levels 1–4 are unlocked for every class.'
                  : maxLevel >= 3
                    ? 'ETF2L verified: Mid / Division 3–4 history found. Levels 1–3 are unlocked for every class.'
                    : maxLevel >= 2
                      ? 'ETF2L verified: Open / Low history found. Levels 1–2 are unlocked for every class.'
                      : 'ETF2L checked: no qualifying Open / Low or higher 6v6 history found. Only Newbie is available.'}
              {verification.highestDivision
                ? ' Highest qualifying division: ' + verification.highestDivision + '.'
                : ''}
            </p>
          ) : props.verificationError === 'profile-not-linked' ? (
            <p class="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm" role="status">
              No ETF2L profile is linked to this Steam account. Newbie is available.
            </p>
          ) : props.verificationError === 'unavailable' ? (
            <p class="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm" role="status">
              ETF2L history could not be checked right now. Refresh the page to try again. Newbie is
              always available.
            </p>
          ) : (
            <p class="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm" role="status">
              Checking your ETF2L 6v6 match history automatically…
            </p>
          )}

          {verificationPending && (
            <form
              class="hidden"
              data-etf2l-auto-verification
              hx-post={'/players/' + actor.player.steamId + '/skill-onboarding/verify'}
              hx-trigger="load"
              hx-target={'#' + id}
              hx-swap="outerHTML"
            />
          )}

          <form
            action={'/players/' + actor.player.steamId + '/skill-onboarding'}
            method="post"
            data-skill-form
          >
            <div class="flex flex-col gap-5">
              <p
                class="hidden rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300"
                data-skill-validation-summary
                role="alert"
              >
                Choose one skill level for every class before saving.
              </p>
              {classes.map(({ name }) => (
                <fieldset
                  class="rounded-md border border-zinc-700 p-4"
                  data-skill-fieldset
                  disabled={verificationPending}
                  tabindex="-1"
                >
                  <legend class="px-2 text-lg font-bold" safe>
                    {classLabels[name]}
                  </legend>
                  <p
                    class="mb-3 hidden rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300"
                    data-skill-error
                    role="alert"
                  >
                    Choose one skill level for this class.
                  </p>
                  <div class="flex flex-wrap gap-2">
                    {skillLevels.map(({ value, label, color, description }) => (
                      <label class="group relative cursor-pointer">
                        <input
                          class="peer sr-only"
                          type="radio"
                          name={'skill_' + name}
                          value={String(value)}
                          disabled={value > maxLevel}
                        />
                        <span
                          aria-describedby={'skill-tooltip-' + name + '-' + String(value)}
                          class={[
                            'inline-flex min-w-24 justify-center rounded-full border px-4 py-2 text-sm font-semibold transition',
                            color,
                            'peer-checked:shadow-md',
                            value > maxLevel && 'cursor-not-allowed opacity-30',
                          ]}
                        >
                          {label}
                        </span>
                        <span
                          id={'skill-tooltip-' + name + '-' + String(value)}
                          role="tooltip"
                          class={[
                            'pointer-events-none absolute bottom-full z-50 mb-3 w-64 max-w-[calc(100vw-64px)] rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-left text-xs leading-relaxed font-normal text-zinc-200 opacity-0 shadow-xl shadow-black/40 transition duration-150 group-hover:opacity-100',
                            value === 1
                              ? 'left-0 translate-x-0'
                              : value === 5
                                ? 'right-0 translate-x-0'
                                : 'left-1/2 -translate-x-1/2',
                          ]}
                        >
                          {description}
                          <span
                            class={[
                              'absolute top-full border-4 border-transparent border-t-zinc-700',
                              value === 1
                                ? 'left-12'
                                : value === 5
                                  ? 'right-12'
                                  : 'left-1/2 -translate-x-1/2',
                            ]}
                          />
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
            <div class="mt-5">
              <button
                type="submit"
                class="button"
                data-variant="accent"
                disabled={verificationPending}
              >
                Save class skills
              </button>
            </div>
          </form>

          <p class="text-xs text-zinc-400">
            These are self-assessed skill tags for each class in 6v6 pickups, not official ETF2L
            divisions. The division examples above are only a rough guide, not an automatic
            conversion.
          </p>
        </div>
      </dialog>
      <script>{`
        const dialog = document.getElementById('${id}');
        if (dialog && !dialog.open) dialog.showModal();

        const form = dialog?.querySelector('[data-skill-form]');
        form?.addEventListener('submit', event => {
          const fieldsets = [...form.querySelectorAll('[data-skill-fieldset]')];
          const missing = fieldsets.filter(
            fieldset => !fieldset.querySelector('input[type="radio"]:checked'),
          );

          const summary = form.querySelector('[data-skill-validation-summary]');
          if (summary) summary.classList.toggle('hidden', missing.length === 0);

          for (const fieldset of fieldsets) {
            const error = fieldset.querySelector('[data-skill-error]');
            if (error) error.classList.toggle('hidden', !missing.includes(fieldset));
            fieldset.classList.toggle('border-red-500', missing.includes(fieldset));
          }

          if (missing.length > 0) {
            event.preventDefault();
            missing[0].focus();
            missing[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });

        form?.addEventListener('change', event => {
          const input = event.target;
          if (!(input instanceof HTMLInputElement) || input.type !== 'radio') return;
          const fieldset = input.closest('[data-skill-fieldset]');
          if (!fieldset) return;
          const error = fieldset.querySelector('[data-skill-error]');
          if (error) error.classList.add('hidden');
          fieldset.classList.remove('border-red-500');
          const missing = [...form.querySelectorAll('[data-skill-fieldset]')].some(
            group => !group.querySelector('input[type="radio"]:checked'),
          );
          const summary = form.querySelector('[data-skill-validation-summary]');
          if (summary) summary.classList.toggle('hidden', !missing);
        });
      `}</script>
    </>
  )
}
