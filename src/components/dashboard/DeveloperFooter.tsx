export function DeveloperFooter() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t bg-card px-6 py-4 text-xs text-muted-foreground">
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Розробник:</span>
        <a
          href="https://www.linkedin.com/in/taras-burda-410401318"
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline-offset-4 hover:underline"
        >
          Burda Taras
        </a>
        <a
          href="mailto:burdataras@gmail.com"
          className="text-primary underline-offset-4 hover:underline"
        >
          burdataras@gmail.com
        </a>
      </span>
    </footer>
  );
}
