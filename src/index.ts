import {
  airdropFactory,
  appendTransactionMessageInstructions,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  generateKeyPairSigner,
  getSignatureFromTransaction,
  lamports,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';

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

  const txMessage = pipe(
    createTransactionMessage({ version: 0 }),
    tx => setTransactionMessageFeePayerSigner(sender, tx),
    tx => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    tx => appendTransactionMessageInstructions([transferIx], tx)
  );

  const signedTransaction = await signTransactionMessageWithSigners(txMessage);
  await sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions })(
    signedTransaction,
    { commitment: 'confirmed' }
  );
  const signature = getSignatureFromTransaction(signedTransaction);

  const { value: postBalanceSender } = await rpc
    .getBalance(sender.address)
    .send();
  const { value: postBalanceRecipient } = await rpc
    .getBalance(recipient.address)
    .send();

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
})();
