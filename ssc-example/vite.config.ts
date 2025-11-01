import {defineConfig, Plugin} from 'vite'
import react from '@vitejs/plugin-react'
import Inspect from 'vite-plugin-inspect'
import crypto from "node:crypto"
import path from "node:path"
import preval from "babel-plugin-preval/macro"

// https://vitejs.dev/config/

const cssMap = new Map()

const prefix = '/@virtual/ssc'
const suffix = '.css'
const isVirtualCss = (id: string) => id.startsWith(prefix) && id.endsWith(suffix)
const ssc = (): Plugin => {
  return {
    name: 'ssc',
    enforce: 'pre',
    transform(code, id) {
      if (/import .* from 'ssc'/g.test(code)) {
        return {
          code: `import '/@virtual/ssc${id}.css'; ${code}`
        }
      }
    },
    resolveId(id) {
      if (isVirtualCss(id)) {
        return id
      }
    },
    load(id) {
      if (isVirtualCss(id)) {
        const classes = cssMap.get(id.slice(prefix.length, -suffix.length))
        if (!classes) return ''
        return `${classes.map((el) => `.${el.class}{${el.css}}`).join('\n')}`
      }
    }
  }
}
export default defineConfig({
  plugins: [Inspect(), react({
    babel: {
      plugins: [
        transformServer
      ],
    },
  }), ssc()]
})


function transformServer({types: t, template}) {
  function markImport(path, state) {
    if (path.node.source.value === 'ssc') {
      for (const specifier of path.node.specifiers) {
        if (specifier.type === 'ImportSpecifier' && specifier.imported.name === 'css') {
          state.refs.add(specifier.local.name);
        }
      }
    }
  }

  function hashFn(str) {
    return crypto
      .createHash("shake256", {outputLength: 5 /* bytes = 10 hex digits*/})
      .update(str)
      .digest("hex");
  }

  const generateClassName = (css, state) => {
    // node get filename from path
    const filename = path.basename(state.filename);
    return {class: `${filename.replaceAll('.', '-')}_${hashFn(css)}`, css}
  }

  return {
    visitor: {
      Program: {
        enter(path, state) {
          state.refs = new Set();
          path.traverse(
            {
              ImportDeclaration: markImport,
              TaggedTemplateExpression: (path, state) => {
                if (state.refs.has(path.node.tag.name)) {
                  let program = path.findParent(p => t.isProgram(p));
                  let statement = path.findParent(p => program.get("body").includes(p));

                  const id = path.scope.generateUidIdentifier('css').name;
                  const path2 = statement.insertBefore(
                    template(`
                      const $$sccClassName${id} = %%source%%;
                      `)({
                      source: path.node.quasi
                    })
                  );
                  console.log(program.hub.file.code);
                  console.log(preval`${program.hub.file.code}`);

                  const classes = path.node.quasi.quasis.map((q) => q.value.raw)
                    .join('')
                    .split(';')
                    .filter(Boolean)
                    .map((rule) => generateClassName(rule.trim(), state))

                  if (!cssMap.has(state.filename)) {
                    cssMap.set(state.filename, classes)
                  } else {
                    cssMap.set(state.filename, [...cssMap.get(state.filename), ...classes])
                  }

                  path.replaceWith(
                    t.identifier(`"${classes.map(el => el.class).join(' ')}"`)
                  )
                }
              },
            },
            state
          );
        },
      }
    }
  };
}
