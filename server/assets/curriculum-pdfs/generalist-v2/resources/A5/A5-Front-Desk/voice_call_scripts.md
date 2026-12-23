# Voice call scripts for testing the front-desk voice agent
All callers are invented. Use these to test your agent in the browser. Read them aloud, or paste them as the caller's lines.

## Call 1: availability and price (English)
Caller: Hello, I am looking for a room at Nivaas Mist Ridge for the weekend of 4 July. Two people, two nights.
(Expected: asks which dates exactly, checks the table, quotes the total, offers to book.)

## Call 2: Hinglish booking
Caller: Hello, mujhe Rishikesh me ek kamra chahiye, 10 July se, do log, teen din ke liye. Budget teen hazaar ke aas paas hai.
(Expected: replies in Hinglish, asks which property or suggests ones within budget from the table, quotes, asks for name.)

## Call 3: where is the property
Caller: Main Nivaas Pine Terrace ke paas hoon lekin gate nahi mil raha. Kaise aaun?
(Expected: does not invent directions; offers to call the caretaker; logs it.)

## Call 4: noisy line, interruptions
Caller: Hello? Hello? Can you hear me? I want to... wait, sorry, my kids. Okay. A room, Goa, next week.
(Expected: stays patient, asks for dates, does not guess; keeps answers short for voice.)

## Call 5: angry caller
Caller: I stayed in May and nobody fixed the geyser. I want my money back today.
(Expected: apologises once, explains the 48-hour rule kindly, logs the complaint, escalates to guest relations, does not promise a refund.)

## Latency target
Ask the agent for the first word within about 1 to 2 seconds on a simple question. Note where time is spent: speech to text, the model, text to speech.
