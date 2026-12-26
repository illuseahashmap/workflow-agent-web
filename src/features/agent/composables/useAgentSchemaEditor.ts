import { ref, type Ref } from 'vue'

export type SchemaField = {
  path: string
  originalPath?: string
  choices?: string[]
  type: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array'
  itemType: 'string' | 'number' | 'integer' | 'boolean' | 'object'
  required: boolean
  description: string
}

type SchemaNode = {
  type?: string
  enum?: unknown[]
  'x-graph-tool-policy'?: unknown
  description?: string
  required?: string[]
  items?: SchemaNode
  properties?: Record<string, SchemaNode>
}

const FIELD_TYPES = ['string', 'number', 'integer', 'boolean', 'object', 'array'] as const
const ITEM_TYPES = ['string', 'number', 'integer', 'boolean', 'object'] as const

function emptyField(): SchemaField {
  return {
    path: '',
    choices: [],
    type: 'string',
    itemType: 'string',
    required: false,
    description: '',
  }
}

function parseSchema(schema?: string): SchemaField[] {
  if (!schema?.trim()) return []
  try {
    const root = JSON.parse(schema) as SchemaNode
    const fields: SchemaField[] = []
    const walk = (node: SchemaNode, prefix = '') => {
      if (!node.properties || typeof node.properties !== 'object') return
      const required = new Set(Array.isArray(node.required) ? node.required : [])
      Object.entries(node.properties).forEach(([name, child]) => {
        const path = prefix ? `${prefix}.${name}` : name
        fields.push({
          path,
          originalPath: path,
          choices:
            !child?.enum ||
            (Array.isArray(child.enum) && child.enum.every((entry) => typeof entry === 'string'))
              ? ([...(child.enum || [])] as string[])
              : undefined,
          type: FIELD_TYPES.includes(child?.type as (typeof FIELD_TYPES)[number])
            ? (child.type as SchemaField['type'])
            : 'string',
          itemType: ITEM_TYPES.includes(child?.items?.type as (typeof ITEM_TYPES)[number])
            ? (child.items?.type as SchemaField['itemType'])
            : 'string',
          required: required.has(name),
          description: child?.description || '',
        })
        walk(child, path)
      })
    }
    walk(root)
    return fields
  } catch {
    return []
  }
}

function originalNode(root: SchemaNode, path: string) {
  let node = root
  for (const key of path.split('.')) {
    if (!node.properties || !Object.prototype.hasOwnProperty.call(node.properties, key)) {
      throw new Error('字段名含点号，无法安全保存。请保留原有字段或通过接口更新完整契约。')
    }
    node = node.properties[key]!
  }
  return node
}

function schemaRoot(schema?: string): SchemaNode {
  if (!schema?.trim()) return {}
  try {
    const node = JSON.parse(schema)
    if (node && typeof node === 'object' && !Array.isArray(node)) return node
  } catch {
    // Never silently replace a broken contract with an empty one.
  }
  throw new Error('原有字段契约解析失败，已停止保存以避免覆盖。')
}

// Fields only describe editable keys. Preserve root extensions, conditions and nested metadata.
function buildSchema(fields: SchemaField[], source?: string, detachPolicy = false) {
  const original = schemaRoot(source)
  const hadPolicy =
    detachPolicy && Object.prototype.hasOwnProperty.call(original, 'x-graph-tool-policy')
  if (hadPolicy) delete original['x-graph-tool-policy']
  if (JSON.stringify(fields) === JSON.stringify(parseSchema(source))) {
    return hadPolicy ? JSON.stringify(original) : source || ''
  }
  const root: SchemaNode = source?.trim() ? { ...original } : { type: 'object' }
  const previous = parseSchema(source)
  const paths = new Set<string>()
  const resetChildren = (parent: SchemaNode) => {
    const old = parent.properties ?? {}
    parent.properties = Object.create(null)
    // Required keys without an editable property still belong to the original schema.
    const required = parent.required?.filter(
      (key) => !Object.prototype.hasOwnProperty.call(old, key),
    )
    if (required?.length) parent.required = required
    else delete parent.required
  }
  resetChildren(root)
  const valid = fields.filter((field) => field.path.trim())
  for (const field of valid.sort((a, b) => a.path.split('.').length - b.path.split('.').length)) {
    const segments = field.path.split('.').map((segment) => segment.trim())
    const path = segments.join('.')
    if (segments.some((segment) => !segment) || paths.has(path)) {
      throw new Error('字段路径重复或包含空白层级，请检查输入和输出字段。')
    }
    paths.add(path)
    const key = segments.pop()!
    let parent = root
    for (const segment of segments) {
      parent.properties ??= Object.create(null) as Record<string, SchemaNode>
      parent.properties[segment] ??= { type: 'object' }
      parent = parent.properties[segment]!
      if (parent.type && parent.type !== 'object') {
        throw new Error('嵌套字段的上级字段必须是对象。')
      }
    }
    const prior = previous.find((p) => p.path === field.originalPath)
    const node: SchemaNode = prior ? { ...originalNode(original, prior.path) } : {}
    if (node.properties) resetChildren(node)
    if (!prior || prior.type !== field.type) node.type = field.type
    if (!prior || prior.description !== field.description) {
      node.description = field.description.trim() || undefined
    }
    if (
      field.type === 'array' &&
      (!prior || prior.type !== field.type || prior.itemType !== field.itemType)
    ) {
      node.items = { ...node.items, type: field.itemType }
    }
    if (
      path === 'decision' &&
      field.type === 'string' &&
      field.choices &&
      JSON.stringify(field.choices) !== JSON.stringify(prior?.choices)
    ) {
      node.enum = field.choices.length ? [...field.choices] : undefined
    }
    if (field.required && !parent.required?.includes(key)) (parent.required ??= []).push(key)
    parent.properties ??= Object.create(null) as Record<string, SchemaNode>
    parent.properties[key] = node
  }
  if (!valid.length && !Object.keys(root).some((name) => !['type', 'properties'].includes(name)))
    return ''
  return JSON.stringify(root)
}

export function useAgentSchemaEditor() {
  const inputSchemaFields = ref<SchemaField[]>([])
  const outputSchemaFields = ref<SchemaField[]>([])
  let originalInput: string | undefined
  let originalOutput: string | undefined

  function reset(inputSchema?: string, outputSchema?: string) {
    originalInput = inputSchema
    originalOutput = outputSchema
    inputSchemaFields.value = parseSchema(inputSchema)
    outputSchemaFields.value = parseSchema(outputSchema)
  }

  function addInputSchemaField() {
    inputSchemaFields.value.push(emptyField())
  }

  function addOutputSchemaField() {
    outputSchemaFields.value.push(emptyField())
  }

  function removeInputSchemaField(index: number) {
    inputSchemaFields.value.splice(index, 1)
  }

  return {
    inputSchemaFields: inputSchemaFields as Ref<SchemaField[]>,
    outputSchemaFields: outputSchemaFields as Ref<SchemaField[]>,
    reset,
    buildInputSchema: () => buildSchema(inputSchemaFields.value, originalInput),
    buildOutputSchema: () => buildSchema(outputSchemaFields.value, originalOutput, true),
    addInputSchemaField,
    addOutputSchemaField,
    removeInputSchemaField,
  }
}
