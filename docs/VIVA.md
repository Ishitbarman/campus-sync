# Viva questions

**1. What is the main difference between Go-Back-N and Selective Repeat?**
After a loss, Go-Back-N resends the lost frame and everything sent after it. Selective Repeat resends only the lost
frame, because its receiver kept the later ones.

**2. Why does the Go-Back-N receiver discard out-of-order frames?**
So that it needs no buffer and only one variable, the expected sequence number. The sender will resend those frames
anyway.

**3. Cumulative versus selective ACK?**
A cumulative ACK n confirms every frame up to n, so a later ACK covers a lost earlier one. A selective ACK confirms only
frame n, which tells the sender exactly what is missing.

**4. What is the largest window with m-bit sequence numbers?**
2^m − 1 for Go-Back-N and 2^(m−1) for Selective Repeat. Any larger and the receiver could mistake a resent old frame for
a new one. This app uses unbounded numbers, so it does not wrap.

**5. What decides the timeout?**
It must be longer than the round-trip time plus processing. Too short causes needless resends; too long wastes time
after a loss. Here the RTT is 200 ms and the timeout is 800 ms; TCP estimates it from measured RTTs.

**6. What happens if an ACK is lost?**
Go-Back-N is usually saved by the next cumulative ACK. Otherwise the timer expires, the frame is resent, and the
receiver recognises the duplicate and acknowledges again without delivering it twice.

**7. Why UDP here?**
TCP already does reliability, so it would hide the protocols we want to show. UDP just sends datagrams, so every
guarantee in this app comes from our own ARQ code.

**8. What happens to efficiency at high loss?**
Both fall, Go-Back-N usually faster, since one loss can cost a whole window. In Selective Repeat the cost is close to one
resend per lost frame.

**9. Why does Selective Repeat need a bigger buffer?**
The receiver must hold up to a window of out-of-order frames until the gap is filled, and the sender keeps a timer per
frame. Go-Back-N's receiver holds nothing.

**10. Where are these used in real life?**
Sliding-window ARQ appears in data-link protocols such as HDLC, in satellite links, in Wi-Fi block acknowledgements and
in reliable protocols built on UDP, such as QUIC (selective acknowledgement).

**11. How is TCP similar?**
TCP uses a sliding window with cumulative ACKs like Go-Back-N, but receivers buffer out-of-order data, and the SACK
option lets the sender resend selectively. So it is a hybrid of the two.

**12. Is Selective Repeat always better? (and why can it be slower in Compare?)**
No. With lost ACKs, Go-Back-N's cumulative ACK can avoid resends that Selective Repeat makes. And if one frame is lost
repeatedly, each retry waits a full timeout, so the transfer can take longer even while sending fewer bytes.
