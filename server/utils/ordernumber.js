

const PROJECT_CODE = process.env.PROJECT_CODE || 'Amigo'

function todayStr() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function generateOrderNo(type, customerSeries) {
  const date   = todayStr()
  const suffix = customerSeries ?? '0000'
  const tag    = type === 'sip' ? 'SUB' : 'SAT'
  return `${PROJECT_CODE}-DG-${tag}-${date}-${suffix}`
}

module.exports = { generateOrderNo }