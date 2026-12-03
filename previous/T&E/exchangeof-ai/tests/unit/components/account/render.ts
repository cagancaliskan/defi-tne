/* Render a server-component tree to static markup: every ASYNC function component in it is
   called and awaited first, the rest (host elements, client components) is left to
   `renderToStaticMarkup`. The account pages compose async frames (<AccountFrame>,
   <SecurityView>), which `renderToStaticMarkup` cannot render on its own. */
import { Children, cloneElement, createElement, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

type AnyProps = Record<string, unknown> & { children?: ReactNode }

function isAsyncComponent(type: unknown): type is (props: AnyProps) => Promise<ReactNode> {
  return typeof type === 'function' && type.constructor?.name === 'AsyncFunction'
}

export async function resolveTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map((n) => resolveTree(n)))
  if (!isValidElement(node)) return node
  const el = node as ReactElement<AnyProps>
  if (isAsyncComponent(el.type)) return resolveTree(await el.type(el.props))
  const children = el.props.children
  if (children === undefined) return el
  const resolved = await Promise.all(Children.toArray(children).map((c) => resolveTree(c)))
  return el.type === Fragment ? createElement(Fragment, null, ...resolved) : cloneElement(el, undefined, ...resolved)
}

export async function renderServer(node: ReactNode): Promise<string> {
  return renderToStaticMarkup((await resolveTree(node)) as ReactElement)
}
