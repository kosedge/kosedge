import {
  getTransparencyClaim,
  type TransparencyClaim,
} from "@/lib/model-transparency-public";

function ClaimParagraph({ claim }: { claim: TransparencyClaim }) {
  return (
    <p
      data-claim={claim.id}
      className="mt-3 text-base leading-7 text-white/75 first:mt-0"
    >
      {claim.text}
    </p>
  );
}

export function TransparencyClaimBlocks({ ids }: { ids: readonly string[] }) {
  return (
    <>
      {ids.map((id) => (
        <ClaimParagraph key={id} claim={getTransparencyClaim(id)} />
      ))}
    </>
  );
}

export function TransparencyClaimList({ ids }: { ids: readonly string[] }) {
  return (
    <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-7 text-white/75">
      {ids.map((id) => {
        const claim = getTransparencyClaim(id);
        return (
          <li key={id} data-claim={id}>
            {claim.text}
          </li>
        );
      })}
    </ul>
  );
}
