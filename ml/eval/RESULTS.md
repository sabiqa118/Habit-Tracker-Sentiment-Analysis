## Sentiment evaluation

120 hand-labeled journal entries, run on 2026-12-04. Labels: {'positive': 39, 'neutral': 32, 'negative': 49}.

| System | Accuracy | Macro-F1 |
| --- | ---: | ---: |
| VADER baseline | 0.608 | 0.605 |
| RoBERTa | 0.792 | 0.787 |

### Accuracy by kind of entry

| Kind | Entries | VADER baseline | RoBERTa |
| --- | ---: | ---: | ---: |
| plain | 57 | 0.77 | 0.89 |
| mixed | 17 | 0.59 | 0.76 |
| negation | 23 | 0.57 | 0.83 |
| sarcasm | 8 | 0.00 | 0.12 |
| understated | 15 | 0.40 | 0.73 |

### Confusion matrix: VADER baseline

Rows are the true label, columns what the model predicted.

| true \ predicted | negative | neutral | positive |
| --- | ---: | ---: | ---: |
| negative | 23 | 15 | 11 |
| neutral | 3 | 21 | 8 |
| positive | 3 | 7 | 29 |

### Confusion matrix: RoBERTa

Rows are the true label, columns what the model predicted.

| true \ predicted | negative | neutral | positive |
| --- | ---: | ---: | ---: |
| negative | 37 | 4 | 8 |
| neutral | 3 | 23 | 6 |
| positive | 1 | 3 | 35 |

### Where the two disagree (34 entries)

| Entry | True | VADER | RoBERTa |
| --- | --- | --- | --- |
| Did groceries and laundry. Nothing special. | neutral | negative | neutral |
| Normal Tuesday. Some emails, a short walk. | neutral | neutral | positive |
| Barely slept, everything felt heavy and slow. | negative | neutral | negative |
| I'm so behind on everything, it's overwhelming. | negative | neutral | negative |
| My code finally compiled and every test passed. | positive | neutral | positive |
| Called my mum for an hour, it really lifted me up. | positive | neutral | positive |
| The study group actually helped, I finally get recursion. | positive | neutral | positive |
| Got the internship offer!! | positive | neutral | positive |
| Not a single panic moment today. | positive | positive | neutral |
| I don't think I've laughed this much in months. | positive | negative | positive |
| Never thought I'd enjoy a 6am workout, but here we are. | positive | negative | positive |
| Decent day. Got some stuff done. | positive | neutral | positive |
| Had pasta for dinner. Early night. | neutral | neutral | positive |
| Busy but okay. Not much to say. | neutral | positive | neutral |
| Fine, I guess. | neutral | positive | neutral |
| Some wins, some losses, mostly average. | neutral | positive | neutral |
| Didn't do much, didn't need to. | neutral | neutral | negative |
| No gym, no reading, but no stress either. | neutral | positive | neutral |
| Headache all day and I couldn't focus on anything. | negative | neutral | negative |
| I feel like I'm falling behind everyone in my class. | negative | positive | negative |
| Friends were great, but I can't shake this sad feeling. | negative | neutral | negative |
| Passed the exam but I'm too drained to care. | negative | positive | negative |
| Fantastic, my laptop died right before saving. | negative | neutral | positive |
| Oh good, more group project drama. | negative | positive | negative |
| Nothing went right today. | negative | neutral | negative |
| I couldn't get out of bed until noon. | negative | neutral | negative |
| Didn't sleep, didn't eat properly, didn't study. | negative | neutral | negative |
| Could have gone better. | negative | positive | neutral |
| Today was a bit much. | negative | neutral | negative |
| Not my day. | negative | neutral | negative |
| Struggled. | negative | negative | neutral |
| couldn't complete my assignment today. | negative | neutral | negative |
| my parents slept before i could talk to them today. | negative | neutral | negative |
| i miss my siblings. | negative | neutral | negative |
