import { toStaffAccount, type StaffAccount } from './staff-account.model'

type AccountCase = { name: string; body: unknown; expected: StaffAccount | null }

const CASES: readonly AccountCase[] = [
  {
    name: 'first and last name',
    body: { email: 'olena@example.com', firstName: 'Olena', lastName: 'Koval' },
    expected: { displayName: 'Olena Koval' },
  },
  {
    name: 'the first name alone',
    body: { email: 'olena@example.com', firstName: 'Olena', lastName: null },
    expected: { displayName: 'Olena' },
  },
  {
    name: 'the email without a name',
    body: { email: 'olena@example.com', firstName: null, lastName: 'Koval' },
    expected: { displayName: 'olena@example.com' },
  },
  {
    name: 'nothing for blank fields',
    body: { email: ' ', firstName: '', lastName: null },
    expected: null,
  },
  { name: 'nothing for a body that is not an object', body: 'Olena', expected: null },
  { name: 'nothing for null', body: null, expected: null },
]

describe('toStaffAccount', () => {
  it.each(CASES)('should read $name', ({ body, expected }) => {
    expect(toStaffAccount(body)).toEqual(expected)
  })
})
