import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from 'node-html-parser'
import { QueueSlot } from './queue-slot'
import { Tf2ClassName } from '../../../../shared/types/tf2-class-name'
import { Gamemode } from '../../../../shared/types/gamemode'
import type { SteamId64 } from '../../../../shared/types/steam-id-64'
import { collections } from '../../../../database/collections'
import { ObjectId } from 'mongodb'
import type { QueueId } from '../../../../database/models/queue.model'
import type { QueueSlotModel } from '../../../../database/models/queue-slot.model'
import type { QueueSlotId } from '../../../types/queue-slot-id'
import { PlayerRole, type PlayerBan } from '../../../../database/models/player.model'

vi.mock('../../../../database/collections', () => ({
  collections: {
    players: { findOne: vi.fn() },
    queueSlots: { findOne: vi.fn() },
    queueFriends: { findOne: vi.fn() },
  },
}))

const actor = {
  steamId: '76561198000000001' as SteamId64,
  hasAcceptedRules: true,
  bans: [] as PlayerBan[],
  verified: true,
  roles: [] as PlayerRole[],
}

const queue = {
  enabled: true,
  skillThreshold: null,
  requireVerification: false,
  gamemode: Gamemode.sixes,
}

const emptySlot = {
  queue: new ObjectId() as QueueId,
  id: 'soldier-0' as QueueSlotId,
  gameClass: Tf2ClassName.soldier,
  player: null,
  ready: false,
}

describe('QueueSlot', () => {
  describe('when slot is empty and there is no actor', () => {
    it('renders the slot wrapper', async () => {
      const html = await QueueSlot({ queue, slot: emptySlot, defaultSkill: undefined })
      const root = parse(html)
      const slot = root.querySelector('.queue-slot')
      expect(slot).not.toBeNull()
      expect(slot!.id).toBe('queue-slot-soldier-0')
      expect(slot!.getAttribute('aria-label')).toBe('Queue slot soldier-0')
      expect(slot!.getAttribute('data-player')).toBeUndefined()
    })

    it('shows flexible players in their alternate empty class slots', async () => {
      const flexibleSlot = {
        ...emptySlot,
        id: 'medic-0' as QueueSlotId,
        gameClass: Tf2ClassName.medic,
        player: {
          steamId: '76561198000000003' as SteamId64,
          name: 'Flexible Player',
          avatarUrl: 'https://example.com/flexible.jpg',
        },
        availableClasses: [Tf2ClassName.medic, Tf2ClassName.soldier],
      } as QueueSlotModel

      const secondEmptySlot = {
        ...emptySlot,
        id: 'soldier-1' as QueueSlotId,
      }
      const allSlots = [emptySlot, secondEmptySlot, flexibleSlot]
      const firstSlotHtml = await QueueSlot({
        slot: emptySlot,
        allSlots,
        defaultSkill: undefined,
      })
      const secondSlotHtml = await QueueSlot({
        slot: secondEmptySlot,
        allSlots,
        defaultSkill: undefined,
      })

      const firstAlternate = parse(firstSlotHtml).querySelector('.queue-slot-alternates')
      const secondAlternate = parse(secondSlotHtml).querySelector('.queue-slot-alternates')
      expect(firstAlternate).not.toBeNull()
      expect(firstAlternate?.text).toContain('Flexible Player')
      expect(secondAlternate).toBeNull()
    })

    it('renders no join button', async () => {
      const html = await QueueSlot({ queue, slot: emptySlot, defaultSkill: undefined })
      const root = parse(html)
      expect(root.querySelector('.join-queue-button')).toBeNull()
    })
  })

  describe('when slot has a player', () => {
    const occupiedSlot = {
      ...emptySlot,
      player: {
        steamId: actor.steamId,
        name: 'Test Player',
        avatarUrl: 'https://example.com/avatar.jpg',
      },
    }

    beforeEach(() => {
      vi.mocked(collections.queueSlots.findOne).mockResolvedValue(null)
      vi.mocked(collections.queueFriends.findOne).mockResolvedValue(null)
    })

    it('renders player info', async () => {
      const html = await QueueSlot({ queue, slot: occupiedSlot })
      const root = parse(html)
      expect(root.querySelector('.player-info')).not.toBeNull()
      expect(root.querySelector('.player-name-text')?.text).toBe('Test Player')
    })

    it('shows the also-available icon beside a flexible player name', async () => {
      const flexibleSlot = {
        ...emptySlot,
        gameClass: Tf2ClassName.medic,
        player: {
          steamId: '76561198000000003' as SteamId64,
          name: 'Flexible Player',
          avatarUrl: 'https://example.com/flexible.jpg',
        },
        availableClasses: [Tf2ClassName.medic, Tf2ClassName.soldier],
      } as QueueSlotModel
      const html = parse(
        await QueueSlot({
          slot: flexibleSlot,
          allSlots: [flexibleSlot, emptySlot],
          defaultSkill: undefined,
        }),
      )

      const icon = html.querySelector('.player-name-link .player-also-available')
      expect(icon).not.toBeNull()
      expect(icon?.getAttribute('aria-label')).toBe('Also available: soldier')
    })

    it('does not show the flexible marker when every alternate class slot is occupied', async () => {
      const flexibleSlot = {
        ...emptySlot,
        id: 'medic-0' as QueueSlotId,
        gameClass: Tf2ClassName.medic,
        player: {
          steamId: '76561198000000003' as SteamId64,
          name: 'Flexible Player',
          avatarUrl: 'https://example.com/flexible.jpg',
        },
        availableClasses: [Tf2ClassName.medic, Tf2ClassName.soldier],
      } as QueueSlotModel
      const occupiedSoldier = {
        ...emptySlot,
        player: {
          steamId: '76561198000000004' as SteamId64,
          name: 'Soldier Player',
          avatarUrl: 'https://example.com/soldier.jpg',
        },
      } as QueueSlotModel
      const html = parse(
        await QueueSlot({
          slot: flexibleSlot,
          allSlots: [flexibleSlot, occupiedSoldier],
          defaultSkill: undefined,
        }),
      )

      expect(html.querySelector('.player-name-link .player-also-available')).toBeNull()
    })

    it('shows the Newbie badge only for the class the player marked as Newbie', async () => {
      vi.mocked(collections.players.findOne).mockResolvedValueOnce({
        skill: {
          [Gamemode.sixes]: {
            [Tf2ClassName.soldier]: 1,
            [Tf2ClassName.scout]: 2,
          },
        },
      })
      const html = await QueueSlot({ queue, slot: occupiedSlot })
      const root = parse(html)
      expect(root.querySelector('.player-name-area [aria-label="Newbie on soldier"]')?.text).toBe(
        'NEWBIE',
      )
    })

    it('identifies the viewer’s own slot', async () => {
      const ownSlot = parse(await QueueSlot({ slot: occupiedSlot, actor }))
      const anonymousSlot = parse(await QueueSlot({ slot: occupiedSlot }))
      const anotherPlayersSlot = parse(
        await QueueSlot({
          slot: occupiedSlot,
          actor: { ...actor, steamId: '76561198000000002' as SteamId64 },
        }),
      )

      expect(ownSlot.querySelector('.queue-slot-own')).not.toBeNull()
      expect(anonymousSlot.querySelector('.queue-slot-own')).toBeNull()
      expect(anotherPlayersSlot.querySelector('.queue-slot-own')).toBeNull()
    })

    it('shows the ready state and keeps the owner’s leave action', async () => {
      const readySlot = { ...occupiedSlot, ready: true }
      const ownSlot = parse(await QueueSlot({ slot: readySlot, actor }))
      const anotherPlayersSlot = parse(await QueueSlot({ slot: readySlot }))

      expect(ownSlot.querySelector('.queue-slot-own.queue-slot-ready')).not.toBeNull()
      expect(ownSlot.querySelector('.leave-queue-button')).not.toBeNull()
      expect(anotherPlayersSlot.querySelector('.queue-slot-ready')).not.toBeNull()
      expect(anotherPlayersSlot.querySelector('.queue-slot-own')).toBeNull()
    })

    it('does not show alternate availability beneath an occupied slot', async () => {
      const flexiblePlayer = {
        steamId: '76561198000000003' as SteamId64,
        name: 'Flexible Player',
        avatarUrl: 'https://example.com/flexible.jpg',
      }
      const occupiedTarget = {
        ...occupiedSlot,
        player: {
          steamId: actor.steamId,
          name: 'Target Player',
          avatarUrl: 'https://example.com/target.jpg',
        },
      }
      const flexibleSlot = {
        ...emptySlot,
        id: 'medic-0' as QueueSlotId,
        gameClass: Tf2ClassName.medic,
        player: flexiblePlayer,
        availableClasses: [Tf2ClassName.medic, Tf2ClassName.soldier],
      } as typeof emptySlot

      const html = await QueueSlot({
        slot: occupiedTarget,
        allSlots: [occupiedTarget, flexibleSlot],
        defaultSkill: undefined,
      })

      expect(parse(html).querySelector('.queue-slot-alternates')).toBeNull()
    })

    it('sets data-player attribute to the player steamId', async () => {
      const html = await QueueSlot({ queue, slot: occupiedSlot })
      const root = parse(html)
      const slot = root.querySelector('.queue-slot')
      expect(slot!.getAttribute('data-player')).toBe('76561198000000001')
    })

    it('renders the player avatar', async () => {
      const html = await QueueSlot({ queue, slot: occupiedSlot })
      const root = parse(html)
      const img = root.querySelector('img')
      expect(img!.getAttribute('src')).toBe('https://example.com/avatar.jpg')
    })

    it('does not render the skill tooltip for a non-admin actor', async () => {
      const html = await QueueSlot({ queue, slot: occupiedSlot, actor })
      const root = parse(html)
      expect(root.querySelector('.fresh-player-icon')).toBeNull()
    })
  })

  describe('when slot has a player and actor is admin', () => {
    const adminActor = { ...actor, roles: [PlayerRole.admin] }
    const occupiedSlot = {
      id: 'soldier-0' as QueueSlotId,
      gameClass: Tf2ClassName.soldier,
      player: {
        steamId: '76561198000000002' as SteamId64,
        name: 'Test Player',
        avatarUrl: 'https://example.com/avatar.jpg',
      },
      ready: false,
    }

    describe('when player has skills set', () => {
      beforeEach(() => {
        vi.mocked(collections.players.findOne).mockResolvedValueOnce({
          skill: { [Gamemode.sixes]: { [Tf2ClassName.scout]: 4, [Tf2ClassName.soldier]: 3 } },
        })
        vi.mocked(collections.queueSlots.findOne).mockResolvedValue(null)
        vi.mocked(collections.queueFriends.findOne).mockResolvedValue(null)
      })

      it('does not render the clover icon', async () => {
        const html = await QueueSlot({ queue, slot: occupiedSlot, actor: adminActor })
        const root = parse(html)
        expect(root.querySelector('.fresh-player-icon')).toBeNull()
      })

      it('renders skill values in the tooltip on the name area', async () => {
        const html = await QueueSlot({ queue, slot: occupiedSlot, actor: adminActor })
        const root = parse(html)
        const tooltip = root.querySelector('.player-name-area .tooltip')
        expect(tooltip).not.toBeNull()
        expect(tooltip!.text).toContain('4')
        expect(tooltip!.text).toContain('3')
        expect(tooltip!.text).not.toContain('No skill assigned')
      })
    })

    describe('when player has no skill assigned', () => {
      beforeEach(() => {
        vi.mocked(collections.players.findOne).mockResolvedValueOnce({ skill: undefined })
        vi.mocked(collections.queueSlots.findOne).mockResolvedValue(null)
        vi.mocked(collections.queueFriends.findOne).mockResolvedValue(null)
      })

      it('renders the clover icon', async () => {
        const html = await QueueSlot({ queue, slot: occupiedSlot, actor: adminActor })
        const root = parse(html)
        expect(root.querySelector('.fresh-player-icon')).not.toBeNull()
      })

      it('renders "No skill assigned" in the tooltip on the name area', async () => {
        const html = await QueueSlot({ queue, slot: occupiedSlot, actor: adminActor })
        const root = parse(html)
        const tooltip = root.querySelector('.player-name-area .tooltip')
        expect(tooltip).not.toBeNull()
        expect(tooltip!.text).toBe('No skill assigned')
      })
    })

    describe.each([Gamemode.ultiduo, Gamemode.bball, Gamemode.ultitrio])(
      'when the gamemode is %s',
      gamemode => {
        beforeEach(() => {
          vi.mocked(collections.queueSlots.findOne).mockResolvedValue(null)
          vi.mocked(collections.queueFriends.findOne).mockResolvedValue(null)
        })

        it('renders neither the clover icon nor the skill tooltip', async () => {
          const html = await QueueSlot({
            queue: { ...queue, gamemode },
            slot: occupiedSlot,
            actor: adminActor,
          })
          const root = parse(html)
          expect(root.querySelector('.fresh-player-icon')).toBeNull()
          expect(root.querySelector('.player-name-area .tooltip')).toBeNull()
          expect(collections.players.findOne).not.toHaveBeenCalled()
        })
      },
    )
  })
})
