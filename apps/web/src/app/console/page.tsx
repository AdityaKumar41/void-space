import { redirect } from 'next/navigation';
export default function Page() {
  redirect('/console/learn/agent');
}

export const metadata = { title: 'Learning workspace — Void Space' };
