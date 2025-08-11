import {
  airdropFactory,
  appendTransactionMessageInstructions,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  generateKeyPairSigner,
  getCompiledTransactionMessageDecoder,
  getSignatureFromTransaction,
  lamports,
  pipe,
  prependTransactionMessageInstruction,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import {
  estimateComputeUnitLimitFactory,
  getSetComputeUnitLimitInstruction,
} from '@solana-program/compute-budget';

(async () => {
  const rpc = createSolanaRpc('http://localhost:8899');
  const rpcSubscriptions = createSolanaRpcSubscriptions('ws://localhost:8900');

  const sender = await generateKeyPairSigner();
  const recipient = await generateKeyPairSigner();

  const LAMPORTS_PER_SOL = 1_000_000_000n;

  await airdropFactory({ rpc, rpcSubscriptions })({
    recipientAddress: sender.address,
    lamports: lamports(LAMPORTS_PER_SOL),
    commitment: 'confirmed',
  });

  const { value: preBalanceSender } = await rpc
    .getBalance(sender.address)
    .send();
  const { value: preBalanceRecipient } = await rpc
    .getBalance(recipient.address)
    .send();

  const transferIx = getTransferSolInstruction({
    source: sender,
    destination: recipient.address,
    amount: lamports(LAMPORTS_PER_SOL / 100n),
  });

  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();

  const txMessage = await pipe(
    createTransactionMessage({ version: 0 }),
    tx => setTransactionMessageFeePayerSigner(sender, tx),
    tx => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    tx => appendTransactionMessageInstructions([transferIx], tx),
    async tx => {
      const estimatedUnits = await estimateComputeUnitLimitFactory({ rpc })(tx);
      console.log('Estimated Units:', estimatedUnits);
      return prependTransactionMessageInstruction(
        getSetComputeUnitLimitInstruction({ units: estimatedUnits }),
        tx
      );
    }
  );

  const signedTransaction = await signTransactionMessageWithSigners(txMessage);
  await sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions })(
    signedTransaction,
    { commitment: 'confirmed' }
  );

  const compiledTransactionMessage =
    getCompiledTransactionMessageDecoder().decode(
      signedTransaction.messageBytes
    );

  const signature = getSignatureFromTransaction(signedTransaction);

  const transaction = await rpc
    .getTransaction(signature, {
      encoding: 'json',
      maxSupportedTransactionVersion: 0,
    })
    .send();

  const { value: postBalanceSender } = await rpc
    .getBalance(sender.address)
    .send();
  const { value: postBalanceRecipient } = await rpc
    .getBalance(recipient.address)
    .send();

  console.log('Compiled Transaction Message: ');
  console.log(JSON.stringify(compiledTransactionMessage, null, 2));

  console.log(
    `Sender prebalance: ${
      Number(preBalanceSender) / Number(LAMPORTS_PER_SOL)
    } SOL`
  );

  console.log(
    `Recipient prebalance: ${
      Number(preBalanceRecipient) / Number(LAMPORTS_PER_SOL)
    } SOL`
  );
  console.log(
    `Sender postbalance: ${
      Number(postBalanceSender) / Number(LAMPORTS_PER_SOL)
    } SOL`
  );
  console.log(
    `Recipient postbalance: ${
      Number(postBalanceRecipient) / Number(LAMPORTS_PER_SOL)
    } SOL`
  );

  console.log(`Transaction signature: ${signature}`);
  console.log('Transaction Details', transaction);
})();
