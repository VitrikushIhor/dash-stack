import { expect, test, type Page } from '@playwright/test'

const AUTHOR = { email: 'learning-e2e@dashstack.app', password: 'secret42' }

async function signIn(page: Page, redirect: string) {
  await page.goto(`/sign-in?redirect=${encodeURIComponent(redirect)}`)
  await page.getByLabel('Email').fill(AUTHOR.email)
  await page.getByLabel('Password').fill(AUTHOR.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(new RegExp(`${redirect}$`))
}

async function confirm(page: Page) {
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Continue' })
    .click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
}

async function changeVisibility(page: Page, visibility: string) {
  await page.getByRole('combobox', { name: 'Set visibility' }).click()
  await page.getByRole('option', { name: visibility }).click()
  await page.getByRole('button', { name: 'Change visibility' }).click()
  await confirm(page)
  await expect(
    page.getByText(`Visibility changed to ${visibility.toLowerCase()}.`)
  ).toBeVisible()
}

async function createPublicSingleChoiceTest(page: Page, title: string) {
  await signIn(page, '/learning/tests/new')
  await page.getByRole('button', { name: 'Create test' }).click()
  await expect(page).toHaveURL(/\/learning\/tests\/[^/]+\/edit$/)
  const testId = page.url().split('/').at(-2)
  if (!testId) throw new Error('Editor route did not include a test ID')

  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(title)
  await page.getByRole('button', { name: 'Add question' }).click()
  await page
    .getByRole('textbox', { name: 'Question prompt' })
    .fill('Which word is a noun?')
  await page.getByRole('textbox', { name: 'Option 1' }).fill('table')
  await page.getByRole('textbox', { name: 'Option 2' }).fill('quickly')
  await page.getByRole('radio', { name: 'Correct answer option 1' }).check()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved.')).toBeVisible()

  await page.getByRole('button', { name: 'Publish saved version' }).click()
  await confirm(page)
  await changeVisibility(page, 'Public')
  return testId
}

test.describe('Learning critical browser flows', () => {
  test('author publishes a public test, a guest scores it, and a private test is hidden from guests', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000)
    const title = `Learning E2E test ${Date.now()}`
    const testId = await createPublicSingleChoiceTest(page, title)

    const guest = await browser.newPage()
    await guest.goto(`/learning/tests/${testId}`)
    await expect(guest.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await guest
      .getByRole('radiogroup', { name: 'Answer for question 1' })
      .getByText('table')
      .click()
    await guest.getByRole('button', { name: 'Submit test' }).click()

    await expect(guest.getByText('Your result')).toBeVisible()
    await expect(
      guest.getByRole('heading', { name: '1 / 1 points' })
    ).toBeVisible()
    await expect(guest.getByText('100%')).toBeVisible()

    await changeVisibility(page, 'Private')
    await guest.goto(`/learning/tests/${testId}`)
    await expect(
      guest.getByRole('heading', { name: 'Test unavailable' })
    ).toBeVisible()
    await expect(
      guest.getByText('Learning test is not available for opening')
    ).toBeVisible()
    await guest.close()
  })

  test('author copies a test into a public topic and a guest completes its exercise', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000)
    const testTitle = `Learning E2E exercise ${Date.now()}`
    const topicTitle = `Learning E2E topic ${Date.now()}`
    await createPublicSingleChoiceTest(page, testTitle)

    await page.goto('/learning/topics/new')
    await page.getByRole('button', { name: 'Create topic' }).click()
    await expect(page).toHaveURL(/\/learning\/topics\/[^/]+\/edit$/)
    const topicId = page.url().split('/').at(-2)
    if (!topicId) throw new Error('Editor route did not include a topic ID')

    await page
      .getByRole('textbox', { name: 'Title', exact: true })
      .fill(topicTitle)
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByText('Draft saved.')).toBeVisible()
    await page.getByRole('button', { name: 'Add exercise' }).click()
    const picker = page.getByRole('dialog', { name: 'Add an exercise' })
    await picker.getByRole('textbox', { name: 'Search tests' }).fill(testTitle)
    await picker
      .getByRole('listitem')
      .filter({ hasText: testTitle })
      .filter({ hasText: 'Published version' })
      .getByRole('button', { name: 'Copy to topic' })
      .click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Draft position 1' })
    ).toContainText(testTitle)

    await page.getByRole('button', { name: 'Publish saved version' }).click()
    await confirm(page)
    await changeVisibility(page, 'Public')

    const guest = await browser.newPage()
    await guest.goto(`/learning/topics/${topicId}`)
    await expect(
      guest.getByRole('heading', { level: 1, name: topicTitle })
    ).toBeVisible()
    await guest.getByRole('link', { name: /Start exercise/ }).first().click()
    await expect(guest).toHaveURL(/\/exercises\//)
    await guest
      .getByRole('radiogroup', { name: 'Answer for question 1' })
      .getByText('quickly')
      .click()
    await guest.getByRole('button', { name: 'Submit test' }).click()

    await expect(
      guest.getByRole('heading', { name: '0 / 1 points' })
    ).toBeVisible()
    await guest.close()
  })
})
