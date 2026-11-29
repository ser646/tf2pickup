import type { PlayerModel, PlayerSkill } from '../../../../database/models/player.model'
import type { QueueModel } from '../../../../database/models/queue.model'
import type { QueueSlotModel } from '../../../../database/models/queue-slot.model'
import { GameClassIcon } from '../../../../html/components/game-class-icon'
import { gamemodeConfigs } from '../../../../gamemodes/configs'
import type { Tf2ClassName } from '../../../../shared/types/tf2-class-name'
import { joinBlocker, type JoinBlockerPlayer } from '../../join-blocker'

type Actor = (JoinBlockerPlayer & Pick<PlayerModel, 'steamId' | 'roles'>) | undefined
type Queue = Pick<QueueModel, 'enabled' | 'requireVerification' | 'skillThreshold' | 'gamemode'>

export function ClassPreferences(props: {
  queue: Queue
  slots: QueueSlotModel[]
  actor: Actor
  defaultSkill: PlayerSkill | undefined
  gameClass: Tf2ClassName
  headingId?: string
  includeInForm?: boolean
  requireDiscordLink?: boolean
}) {
  const classConfig = gamemodeConfigs[props.queue.gamemode].classes.find(
    item => item.name === props.gameClass,
  )
  if (!props.actor || !classConfig) {
    return (
      <h2
        id={props.headingId ?? 'queue-class-preference-' + props.gameClass}
        class="queue-class-heading"
      >
        <GameClassIcon gameClass={props.gameClass} size={32} />
        <span>{props.gameClass}</span>
        <svg
          class="queue-class-join-icon"
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" x2="3" y1="12" y2="12" />
        </svg>
      </h2>
    )
  }

  const ownSlot = props.slots.find(slot => slot.player?.steamId === props.actor?.steamId)
  const classSlots = props.slots.filter(slot => slot.gameClass === props.gameClass)
  const canMoveFlexiblePlayerHere = props.slots.some(slot => {
    if (
      !slot.player ||
      slot.gameClass === props.gameClass ||
      !(slot.availableClasses ?? [slot.gameClass]).includes(props.gameClass)
    ) {
      return false
    }

    return (slot.availableClasses ?? [slot.gameClass]).some(
      alternateClass =>
        alternateClass !== props.gameClass &&
        alternateClass !== slot.gameClass &&
        props.slots.some(candidate => candidate.gameClass === alternateClass && !candidate.player),
    )
  })
  const primarySlot =
    (ownSlot?.gameClass === props.gameClass ? ownSlot : undefined) ??
    classSlots.find(slot => !slot.player) ??
    (canMoveFlexiblePlayerHere ? classSlots[0] : undefined)
  const selected = ownSlot
    ? [...new Set([ownSlot.gameClass, ...(ownSlot.availableClasses ?? [])])]
    : []
  const isPrimary = ownSlot?.gameClass === props.gameClass
  const blocker = joinBlocker(
    props.actor,
    { gameClass: props.gameClass },
    props.queue,
    props.defaultSkill,
    props.requireDiscordLink,
  )
  const checked = selected.includes(props.gameClass)

  return (
    <div
      id={props.headingId ?? 'queue-class-preference-' + props.gameClass}
      class={[
        'queue-class-heading',
        'queue-class-heading-selectable',
        isPrimary && 'queue-class-heading-primary',
        checked && 'queue-class-heading-selected',
        blocker && 'queue-class-heading-disabled',
      ]}
    >
      <button
        type="button"
        class="queue-class-primary-button"
        data-class-primary
        data-class-primary-join={primarySlot?.id}
        disabled={!!blocker || !primarySlot}
        title={
          blocker ??
          (primarySlot
            ? 'Click to join as ' + props.gameClass
            : 'No free slot or flexible player available for ' + props.gameClass)
        }
        aria-label={'Join as ' + props.gameClass}
      >
        <GameClassIcon gameClass={props.gameClass} size={32} />
        <span>{props.gameClass}</span>
        <svg
          class="queue-class-join-icon"
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" x2="3" y1="12" y2="12" />
        </svg>
      </button>
      <label class="queue-class-also-available" title={'Also available: ' + props.gameClass}>
        <input
          type="checkbox"
          {...(props.includeInForm === false ? {} : { name: 'classes' })}
          value={props.gameClass}
          checked={checked}
          disabled={!!blocker || !ownSlot || classSlots.length === 0}
          data-class-preference
          data-class-preference-join={ownSlot?.id}
          aria-label={'Also available: ' + props.gameClass}
        />
        <span>Also available</span>
      </label>
    </div>
  )
}
