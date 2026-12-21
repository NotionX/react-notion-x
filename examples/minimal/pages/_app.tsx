import type { AppProps } from 'next/app'
// core styles shared by all of react-notion-x (required)
import 'react-notion-x/styles.css'
import '../styles/globals.css'

// used for code syntax highlighting (optional)
// import 'prismjs/themes/prism-tomorrow.css'

// used for rendering equations (optional)
// import 'katex/dist/katex.min.css'

function MyApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />
}

export default MyApp
