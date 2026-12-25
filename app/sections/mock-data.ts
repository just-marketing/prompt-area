export const USERS = [
  { value: 'copywriter', label: 'Copywriter', description: 'Ad copy & content' },
  { value: 'strategist', label: 'Strategist', description: 'Campaign planning' },
  { value: 'analyst', label: 'Analyst', description: 'Performance insights' },
  { value: 'outreach', label: 'Outreach', description: 'Sales prospecting' },
  { value: 'designer', label: 'Designer', description: 'Visual & brand assets' },
]

// The hero lists agents and files under one @ to show grouped suggestions.
export const MENTIONS = [
  { value: 'brand-guide', label: 'brand-guide.pdf', description: 'Shared drive', group: 'Files' },
  { value: 'q4-results', label: 'q4-results.csv', description: 'Shared drive', group: 'Files' },
  ...USERS.map((user) => ({ ...user, group: 'Agents' })),
]

export const COMMANDS = [
  {
    value: 'deep-research',
    label: 'deep-research',
    description: 'Research a topic in depth',
  },
  {
    value: 'summarize',
    label: 'summarize',
    description: 'Summarize the conversation',
  },
  {
    value: 'create-slides',
    label: 'create-slides',
    description: 'Generate a slide deck',
  },
  {
    value: 'draft-email',
    label: 'draft-email',
    description: 'Compose a sales email',
  },
  { value: 'analyze', label: 'analyze', description: 'Break down key metrics' },
]

export const TAGS = [
  { value: 'campaign', label: 'campaign', description: 'Marketing initiatives' },
  { value: 'lead-gen', label: 'lead-gen', description: 'Top-of-funnel capture' },
  { value: 'conversion', label: 'conversion', description: 'Funnel optimization' },
  { value: 'branding', label: 'branding', description: 'Brand & identity' },
  { value: 'outbound', label: 'outbound', description: 'Cold outreach' },
]
