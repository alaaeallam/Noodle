const { GraphQLError } = require('graphql')

const measureSelectionSetDepth = (
  selectionSet,
  fragments,
  depth = 0,
  visited = new Set()
) => {
  if (!selectionSet || !Array.isArray(selectionSet.selections)) {
    return depth
  }

  let max = depth
  for (const selection of selectionSet.selections) {
    if (selection.kind === 'Field') {
      if (selection.name?.value === '__typename') continue
      const childDepth = selection.selectionSet
        ? measureSelectionSetDepth(
          selection.selectionSet,
          fragments,
          depth + 1,
          visited
        )
        : depth + 1
      if (childDepth > max) max = childDepth
    } else if (selection.kind === 'InlineFragment') {
      const childDepth = measureSelectionSetDepth(
        selection.selectionSet,
        fragments,
        depth,
        visited
      )
      if (childDepth > max) max = childDepth
    } else if (selection.kind === 'FragmentSpread') {
      const fragName = selection.name?.value
      if (!fragName || visited.has(fragName)) continue
      const frag = fragments[fragName]
      if (!frag) continue
      visited.add(fragName)
      const childDepth = measureSelectionSetDepth(
        frag.selectionSet,
        fragments,
        depth,
        visited
      )
      visited.delete(fragName)
      if (childDepth > max) max = childDepth
    }
  }
  return max
}

const createDepthLimitRule = (maxDepth = 12) => {
  return context => {
    const doc = context.getDocument()
    const fragments = {}
    for (const def of doc.definitions) {
      if (def.kind === 'FragmentDefinition' && def.name?.value) {
        fragments[def.name.value] = def
      }
    }

    return {
      OperationDefinition(node) {
        const depth = measureSelectionSetDepth(node.selectionSet, fragments, 0)
        if (depth > maxDepth) {
          context.reportError(
            new GraphQLError(
              `Query exceeds maximum allowed depth of ${maxDepth}`,
              { nodes: [node] }
            )
          )
        }
      }
    }
  }
}

module.exports = { createDepthLimitRule, measureSelectionSetDepth }
