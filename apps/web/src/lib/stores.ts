import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type State = {
  theme: 'light' | 'dark' | 'system'; setTheme: (theme: State['theme']) => void;
  practice: boolean; setPractice: (value: boolean) => void;
  offset: number; setOffset: (value: number) => void;
}
export const usePreferences = create<State>()(persist(set => ({
  theme: 'system', setTheme: theme => set({ theme }),
  practice: false, setPractice: practice => set({ practice }),
  offset: 0, setOffset: offset => set({ offset: Math.max(-3000, Math.min(3000, offset)) })
}), { name: 'uaena-preferences' }))
