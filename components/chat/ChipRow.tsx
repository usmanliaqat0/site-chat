import { Chip } from "@/components/ui/Chip";

type ChipRowProps = {
  label: string;
  questions: string[];
  onSelect?: (question: string) => void;
  disabled?: boolean;
};

/** A row of question chips: suggested questions or follow-ups. */
export function ChipRow({ label, questions, onSelect, disabled }: ChipRowProps) {
  if (questions.length === 0) return null;

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {questions.map((question) => (
        <Chip key={question} label={question} onSelect={onSelect} disabled={disabled} />
      ))}
    </div>
  );
}
