"use client";
/** Big 3×4 number pad. Glove-friendly: 72 px keys. */
export function Keypad({ onDigit, onDelete, delLabel }: { onDigit: (d: string) => void; onDelete: () => void; delLabel: string }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
  return (
    <div className="grid grid-cols-3 gap-3">
      {keys.map((k, i) =>
        k === "" ? <span key={i} /> : (
          <button key={i} type="button" onClick={() => (k === "del" ? onDelete() : onDigit(k))}
            aria-label={k === "del" ? delLabel : k}
            className="min-h-[72px] rounded-xl border-4 border-ink bg-white text-3xl font-black active:bg-safety">
            {k === "del" ? "⌫" : k}
          </button>
        ),
      )}
    </div>
  );
}
