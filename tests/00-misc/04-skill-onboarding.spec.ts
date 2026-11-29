import { MongoClient } from 'mongodb'
import { test } from '@playwright/test'
import { expect } from '../fixtures/expect'
import { users } from '../data'

const newcomer = users.find(({ name }) => name === 'Newcomer')!
const onboardingSettingKey = 'players.skill_onboarding_enabled'
let previousOnboardingSetting: { key: string; value: boolean } | null = null

async function updateTestConfiguration(enabled: boolean) {
  const client = new MongoClient(process.env.MONGODB_URI!)
  try {
    await client.connect()
    await client
      .db()
      .collection('configuration')
      .updateOne({ key: onboardingSettingKey }, { $set: { value: enabled } }, { upsert: true })
  } finally {
    await client.close()
  }
}

async function setNewcomerEtf2lVerification(maxLevel: 1 | 2 | 3 | 4 | 5, highestDivision: string) {
  const client = new MongoClient(process.env.MONGODB_URI!)
  try {
    await client.connect()
    await client
      .db()
      .collection('players')
      .updateOne(
        { steamId: newcomer.steamId },
        {
          $set: {
            etf2lSkillVerification: {
              apiVersion: 2,
              verificationVersion: 6,
              checkedAt: new Date(),
              maxLevel,
              highestDivision,
              qualifyingMatches: 3,
            },
          },
        },
      )
  } finally {
    await client.close()
  }
}

async function resetNewcomer() {
  const client = new MongoClient(process.env.MONGODB_URI!)
  try {
    await client.connect()
    await client
      .db()
      .collection('players')
      .updateOne(
        { steamId: newcomer.steamId },
        {
          $set: { hasAcceptedRules: false },
          $unset: {
            skill: 1,
            skillOnboardingCompletedAt: 1,
            etf2lSkillVerification: 1,
          },
        },
      )
  } finally {
    await client.close()
  }
}

test.beforeAll(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required to configure skill onboarding for this test')
  }

  const client = new MongoClient(process.env.MONGODB_URI)
  try {
    await client.connect()
    const configuration = client.db().collection<{ key: string; value: boolean }>('configuration')
    previousOnboardingSetting = await configuration.findOne({ key: onboardingSettingKey })
  } finally {
    await client.close()
  }
})

test.afterAll(async () => {
  if (!process.env.MONGODB_URI) return

  const client = new MongoClient(process.env.MONGODB_URI)
  try {
    await client.connect()
    const configuration = client.db().collection('configuration')
    if (previousOnboardingSetting) {
      await configuration.replaceOne({ key: onboardingSettingKey }, previousOnboardingSetting, {
        upsert: true,
      })
    } else {
      await configuration.deleteOne({ key: onboardingSettingKey })
    }
  } finally {
    await client.close()
  }

  await resetNewcomer()
})

test('does not show skill onboarding when the feature is disabled @6v6', async ({ page }) => {
  await updateTestConfiguration(false)
  await resetNewcomer()
  await page.goto(`/auth/test?steamId=${newcomer.steamId}&acceptedRules=false`)

  const acceptRulesDialog = page.getByTitle('Accept rules dialog')
  await expect(acceptRulesDialog).toBeVisible()
  await acceptRulesDialog.getByRole('button', { name: 'I accept these rules' }).click()
  await expect(acceptRulesDialog).not.toBeVisible()
  await expect(page.locator('#skill-onboarding-dialog')).toHaveCount(0)
})

test('unverified players automatically check ETF2L history and can choose Newbie @6v6', async ({
  page,
}) => {
  await updateTestConfiguration(true)
  await resetNewcomer()
  await page.goto(`/auth/test?steamId=${newcomer.steamId}&acceptedRules=false`)
  await page.getByRole('button', { name: 'I accept these rules' }).click()

  const dialog = page.locator('#skill-onboarding-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Verify ETF2L history' })).toHaveCount(0)
  await expect(dialog.locator('[data-etf2l-auto-verification]')).toHaveCount(0, {
    timeout: 15_000,
  })
  await expect(dialog.getByRole('status')).toBeVisible()
  for (const className of ['Scout', 'Soldier', 'Demoman', 'Medic']) {
    const group = dialog.getByRole('group', { name: className })
    await expect(group.getByRole('radio', { name: 'Newbie' })).toBeEnabled()
    await expect(group.getByRole('radio', { name: 'Beginner' })).toBeDisabled()
    await expect(group.getByRole('radio', { name: 'Familiar' })).toBeDisabled()
  }
})

test('new players can choose class skills and cannot bypass ETF2L level limits @6v6', async ({
  page,
}) => {
  await updateTestConfiguration(true)
  await resetNewcomer()
  await setNewcomerEtf2lVerification(3, 'Mid')
  await page.goto(`/auth/test?steamId=${newcomer.steamId}&acceptedRules=false`)
  await page.getByRole('button', { name: 'I accept these rules' }).click()

  const dialog = page.locator('#skill-onboarding-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Choose your 6v6 class skills' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Verify ETF2L history' })).toHaveCount(0)

  const classes = ['Scout', 'Soldier', 'Demoman', 'Medic']
  for (const className of classes) {
    const classGroup = dialog.getByRole('group', { name: className })
    await expect(classGroup).toBeVisible()
    await expect(classGroup.getByRole('radio', { name: 'Experienced' })).toBeDisabled()
    await expect(classGroup.getByRole('radio', { name: 'Professional' })).toBeDisabled()
  }

  const bypass = await page.request.post(`/players/${newcomer.steamId}/skill-onboarding`, {
    form: {
      skill_scout: '4',
      skill_soldier: '1',
      skill_demoman: '1',
      skill_medic: '1',
    },
  })
  expect(bypass.status()).toBe(403)

  await dialog.getByRole('button', { name: 'Save class skills' }).click()
  const scoutGroup = dialog.getByRole('group', { name: 'Scout' })
  await expect(scoutGroup.locator('[data-skill-error]')).toBeVisible()
  await expect(dialog.locator('[data-skill-validation-summary]')).toBeVisible()
  await expect(
    dialog.getByRole('group', { name: 'Soldier' }).locator('[data-skill-error]'),
  ).toBeVisible()

  const choices = [
    ['Scout', 'Beginner'],
    ['Soldier', 'Familiar'],
    ['Demoman', 'Newbie'],
    ['Medic', 'Beginner'],
  ] as const

  for (const [className, label] of choices) {
    const classGroup = dialog.getByRole('group', { name: className })
    const skill = classGroup.getByText(label, { exact: true })
    if (className === 'Scout') {
      const newbie = classGroup.getByText('Newbie', { exact: true })
      await newbie.hover()
      const newbieTooltipBounds = await dialog.locator('#skill-tooltip-scout-1').boundingBox()
      const dialogBounds = await dialog.boundingBox()
      expect(newbieTooltipBounds).not.toBeNull()
      expect(dialogBounds).not.toBeNull()
      expect(newbieTooltipBounds!.x).toBeGreaterThanOrEqual(dialogBounds!.x)
      expect(newbieTooltipBounds!.x + newbieTooltipBounds!.width).toBeLessThanOrEqual(
        dialogBounds!.x + dialogBounds!.width,
      )

      const tooltip = dialog.locator('#skill-tooltip-scout-2')
      await skill.hover()
      await expect(tooltip).toHaveCSS('opacity', '1')
      await skill.click()
      await expect(classGroup.locator('[data-skill-error]')).toBeHidden()
      await expect(dialog.locator('[data-skill-validation-summary]')).toBeVisible()
      await expect(classGroup.getByRole('radio', { name: label })).toBeChecked()
      await expect(tooltip).toHaveCSS('opacity', '1')
      await page.mouse.move(0, 0)
      await expect(tooltip).toHaveCSS('opacity', '0')
      await skill.hover()
      await expect(tooltip).toHaveCSS('opacity', '1')
    } else {
      await skill.click()
    }
    await expect(classGroup.getByRole('radio', { name: label })).toBeChecked()
  }
  await expect(dialog.locator('[data-skill-validation-summary]')).toBeHidden()
  for (const className of classes) {
    await expect(
      dialog.getByRole('group', { name: className }).locator('[data-skill-error]'),
    ).toBeHidden()
  }

  await dialog.getByRole('button', { name: 'Save class skills' }).click()
  await expect(dialog).not.toBeVisible()

  const client = new MongoClient(process.env.MONGODB_URI!)
  try {
    await client.connect()
    const savedPlayer = (await client
      .db()
      .collection('players')
      .findOne(
        { steamId: newcomer.steamId },
        { projection: { 'skill.6v6': 1, skillOnboardingCompletedAt: 1 } },
      )) as unknown as {
      skill?: { '6v6'?: Record<string, number> }
      skillOnboardingCompletedAt?: Date
    } | null

    expect(savedPlayer?.skill?.['6v6']).toEqual({
      scout: 2,
      soldier: 3,
      demoman: 1,
      medic: 2,
    })
    expect(savedPlayer?.skillOnboardingCompletedAt).toBeTruthy()
  } finally {
    await client.close()
  }
})
