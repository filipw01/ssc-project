import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { css } from 'ssc';

const styles = css`
  background: green;
  padding: 20px
`

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <div className={styles}>
      <App />
    </div>
  </React.StrictMode>,
)
