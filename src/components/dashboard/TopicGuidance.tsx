import { BookOpen, ExternalLink, FileText, ShieldCheck } from "lucide-react";

type Section = "cases" | "indicators" | "bites" | "activity" | "incidence";

const incidenceDocuments = [
  {
    number: "№ 1726 від 30.07.2020",
    title: "«Про затвердження Порядку ведення обліку, звітності та епідеміологічного нагляду (спостереження) за інфекційними хворобами та Переліку інфекційних хвороб, що підлягають реєстрації»",
    scope: "Базовий нормативний документ для реєстрації випадків інфекційних хвороб, обліку, звітності, обміну інформацією та епідеміологічного нагляду. Визначає перелік інфекцій, що підлягають реєстрації, і порядок повідомлення про підозру або випадок.",
    href: "https://zakon.rada.gov.ua/laws/show/z1332-20#Text",
    source: "База законодавства Верховної Ради України",
    priorityLabel: "Ключовий документ з реєстрації та звітності",
  },
  {
    number: "№ 1623 від 21.09.2024",
    title: "Стандарт медичної допомоги «Хвороба Лайма»",
    scope: "Основний чинний документ для клінічної практики: діагностика, ведення та лікування пацієнтів із хворобою Лайма.",
    href: "https://moz.gov.ua/uk/decrees/nakaz-moz-ukrayini-vid-21-09-2024-1623-pro-zatverdzhennya-standartu-medichnoyi-dopomogi-hvoroba-lajma",
    source: "МОЗ України",
    priorityLabel: "Основний клінічний стандарт",
  },
  {
    number: "№ 218 від 16.05.2005",
    title: "«Про посилення заходів з діагностики та профілактики іксодових кліщових бореліозів в Україні»",
    scope: "Історичні організаційно-методичні положення щодо епідеміології, діагностики та профілактики іксодових кліщових бореліозів.",
    href: "https://www.mozdocs.kiev.ua/view.php?id=4052",
    source: "Архів нормативних документів МОЗ",
    priorityLabel: "",
  },
  {
    number: "№ 369 від 13.05.2013",
    title: "Методичні рекомендації «Неспецифічна профілактика трансмісивних природно-вогнищевих інфекцій, що передаються іксодовими кліщами»",
    scope: "Профілактичні заходи для населення та організація неспецифічного захисту від укусів іксодових кліщів.",
    href: "https://zakon.rada.gov.ua/rada/show/v0369282-13#Text",
    source: "База законодавства Верховної Ради України",
    priorityLabel: "",
  },
];

export function TopicGuidance({ section }: { section: Section }) {
  if (section !== "incidence") return null;

  return (
    <section className="chart-panel space-y-4">
      <div className="flex items-center gap-2">
        <BookOpen className="size-5 text-primary" />
        <h2 className="panel-title mb-0">Нормативна та методична база з хвороби Лайма</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Нормативні документи та методичні матеріали щодо реєстрації й обліку випадків,
        клінічної допомоги, епідеміологічного нагляду та профілактики іксодових кліщових бореліозів.
      </p>
      <div className="space-y-3">
        {incidenceDocuments.map((doc) => (
          <article key={doc.href} className="rounded-lg border p-3 sm:p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="text-xs font-semibold text-muted-foreground">{doc.number}</span>
              {doc.priorityLabel && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  {doc.priorityLabel}
                </span>
              )}
            </div>
            <h3 className="text-sm font-semibold leading-relaxed">{doc.title}</h3>
            <p className="text-sm text-muted-foreground">{doc.scope}</p>
            <a
              className="inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
              href={doc.href}
              target="_blank"
              rel="noreferrer"
            >
              {doc.source} <ExternalLink className="size-3.5" />
            </a>
          </article>
        ))}
      </div>

    </section>
  );
}
