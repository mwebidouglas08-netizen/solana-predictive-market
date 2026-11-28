import { Connection, Commitment } from "@solana/web3.js";
export declare function getConnection(rpcUrl?: string, commitment?: Commitment): Connection;
export declare function explorerTx(signature: string, cluster?: string): string;
