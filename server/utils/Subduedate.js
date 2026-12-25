// ── Calculate next due date from current date + frequency ────────────────────
// frequency: 'daily' | 'weekly' | 'monthly'

function calcNextDueDate(fromDate, frequency) {
  const d = new Date(fromDate)

  if (frequency === 'daily') {
    d.setDate(d.getDate() + 1)
  } else if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7)
  } else if (frequency === 'monthly') {
    d.setMonth(d.getMonth() + 1)
  } else {
    throw new Error(`Unknown frequency: ${frequency}`)
  }


  d.setHours(0, 0, 0, 0)
  return d
}

module.exports = { calcNextDueDate }