import React, { useEffect, useState } from 'react'
import Dashboard from './Dashboard'
import { sampleInventory, change } from './demo'

export default function DemoPanel({ onExit }) {
  const [data, setData] = useState(sampleInventory)
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const title = document.title
    document.title = 'Demonstração · Insurgência'
    return () => {
      document.title = title
    }
  }, [])
  function reset() {
    setData(sampleInventory())
    setGeneration((value) => value + 1)
    window.scrollTo(0, 0)
  }
  function load(action, payload) {
    setData(change(data, action, payload))
  }
  return (
    <Dashboard
      key={generation}
      state={data}
      load={load}
      demo
      switchMode={onExit}
      resetDemo={reset}
    />
  )
}
