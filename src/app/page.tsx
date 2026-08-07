export default function Home() {
  return (
    <div className="grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20 font-[family-name:var(--font-geist-sans)]">
      <main className="flex flex-col gap-8 row-start-2 items-center sm:items-start">
        <h1 className="text-4xl font-bold tracking-tight">Welcome to Next.js</h1>
        <p className="text-muted-foreground text-lg">
          Get started by editing <code className="bg-muted px-1.5 py-0.5 rounded font-mono text-sm">src/app/page.tsx</code>
        </p>

        <div className="flex gap-4 items-center flex-col sm:flex-row">
          <a
            className="rounded-full border border-solid border-transparent transition-colors flex items-center justify-center bg-foreground text-background gap-2 hover:bg-[#383838] dark:hover:bg-[#ccc] text-sm sm:text-base h-10 sm:h-12 px-4 sm:px-5"
            href="https://nextjs.org/docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            Read our docs
          </a>
          <a
            className="rounded-full border border-solid border-black/[.08] dark:border-white/[.145] transition-colors flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#1a1a1a] hover:border-transparent text-sm sm:text-base h-10 sm:h-12 px-4 sm:px-5 sm:min-w-44"
            href="https://nextjs.org/learn"
            target="_blank"
            rel="noopener noreferrer"
          >
            Learn Next.js
          </a>
        </div>
      </main>
      <footer className="row-start-3 flex gap-6 flex-wrap items-center justify-center text-sm text-muted-foreground">
        <a className="hover:underline" href="https://nextjs.org/learn" target="_blank" rel="noopener noreferrer">
          Learn
        </a>
        <a className="hover:underline" href="https://nextjs.org/templates" target="_blank" rel="noopener noreferrer">
          Templates
        </a>
        <a className="hover:underline" href="https://nextjs.org/docs" target="_blank" rel="noopener noreferrer">
          Docs →
        </a>
      </footer>
    </div>
  );
}
