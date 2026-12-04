import { describe, expect, it } from 'vitest'
import { addRun, randomHandle, topRows, type BoardEntry } from './leaderboard'

const e = (id: string, score: number): BoardEntry => ({ id, handle: `Surfeur #${id}`, score })

describe('leaderboard', () => {
  it('sorts by score and keeps 20', () => {
    let list: BoardEntry[] = []
    for (let i = 0; i < 25; i++) list = addRun(list, e(String(i), i * 10))
    expect(list).toHaveLength(20)
    expect(list[0].score).toBe(240)
  })

  it('always shows the current run, at its real rank', () => {
    const list = [e('a', 900), e('b', 800), e('c', 700), e('d', 600), e('me', 100)]
    const rows = topRows(list, 'me')
    expect(rows).toHaveLength(4)
    expect(rows[3]).toMatchObject({ id: 'me', rank: 5, me: true })
    expect(topRows(list, 'a')[0]).toMatchObject({ rank: 1, me: true })
  })

  it('anonymous handles only', () => {
    expect(randomHandle('La Piste', () => 0)).toBe('Surfeur #1')
    expect(randomHandle('La Piste', () => 0.7)).toBe('Gardien La Piste')
  })
})
