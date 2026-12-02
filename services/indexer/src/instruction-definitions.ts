export const PM_AMM_INSTRUCTIONS = [
  {
    name: "initialize_market",
    discriminator: [35, 35, 189, 193, 155, 48, 170, 203],
    accountNames: [
      "authority", "market", "collateral_mint", "yes_mint",
      "no_mint", "vault", "yes_metadata", "no_metadata",
      "token_metadata_program", "system_program", "token_program", "rent",
    ],
  },
  {
    name: "swap",
    discriminator: [248, 198, 158, 145, 225, 117, 135, 200],
    accountNames: [
      "signer", "market", "collateral_mint", "yes_mint", "no_mint",
      "vault", "user_collateral", "user_yes", "user_no",
      "dao_usdc", "creator_usdc", "token_program",
    ],
  },
  {
    name: "deposit_liquidity",
    discriminator: [245, 99, 59, 25, 151, 71, 233, 249],
    accountNames: [
      "signer", "market", "collateral_mint", "vault",
      "user_collateral", "lp_position", "system_program", "token_program",
    ],
  },
  {
    name: "withdraw_liquidity",
    discriminator: [149, 158, 33, 185, 47, 243, 253, 31],
    accountNames: [
      "signer", "market", "collateral_mint", "yes_mint", "no_mint",
      "lp_position", "user_yes", "user_no", "token_program",
    ],
  },
  {
    name: "redeem_pair",
    discriminator: [157, 102, 125, 192, 31, 48, 165, 114],
    accountNames: [
      "signer", "market", "collateral_mint", "yes_mint", "no_mint",
      "vault", "user_yes", "user_no", "user_collateral", "token_program",
    ],
  },
  {
    name: "claim_winnings",
    discriminator: [161, 215, 24, 59, 14, 236, 242, 221],
    accountNames: [
      "signer", "market", "collateral_mint", "yes_mint", "no_mint",
      "vault", "user_yes", "user_no", "user_collateral", "token_program",
    ],
  },
  {
    name: "claim_lp_residuals",
    discriminator: [245, 137, 197, 230, 204, 93, 183, 28],
    accountNames: [
      "signer", "market", "yes_mint", "no_mint",
      "lp_position", "user_yes", "user_no", "token_program",
    ],
  },
  {
    name: "resolve_market",
    discriminator: [155, 23, 80, 173, 46, 74, 23, 239],
    accountNames: ["signer", "market"],
  },
  {
    name: "accrue",
    discriminator: [23, 76, 128, 149, 229, 247, 72, 228],
    accountNames: ["market"],
  },
  {
    name: "resolve_group_leg",
    discriminator: [177, 186, 101, 235, 171, 48, 122, 23],
    accountNames: ["group_market", "market"],
  },
  {
    name: "attach_leg_to_group",
    discriminator: [28, 153, 111, 127, 89, 110, 164, 253],
    accountNames: ["authority", "group_market", "market"],
  },
] as const;

export type PmAmmInstruction = (typeof PM_AMM_INSTRUCTIONS)[number];

export interface DecodedPmAmmInstruction {
  definition: PmAmmInstruction;
  accountMap: Record<string, number>;
  legIndex?: number;
}

export function decodePmAmmInstruction(
  data: Uint8Array,
  accountIndexes: readonly number[],
): DecodedPmAmmInstruction | null {
  if (data.length < 8) return null;

  const definition = PM_AMM_INSTRUCTIONS.find((item) =>
    item.discriminator.every((byte, index) => data[index] === byte),
  );

  if (!definition) return null;

  const accountMap: Record<string, number> = {};

  definition.accountNames.forEach((name, index) => {
    const accountIndex = accountIndexes[index];
    if (accountIndex !== undefined) {
      accountMap[name] = accountIndex;
    }
  });

  const hasLegIndex =
    definition.name === "resolve_group_leg" ||
    definition.name === "attach_leg_to_group";

  return {
    definition,
    accountMap,
    ...(hasLegIndex && data.length >= 9 ? { legIndex: data[8] } : {}),
  };
}
