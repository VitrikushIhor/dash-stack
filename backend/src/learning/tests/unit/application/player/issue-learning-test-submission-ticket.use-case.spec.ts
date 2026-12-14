import { createTestTicketService } from '../../../fixtures/learning-operation-tickets';
import { IssueLearningTestSubmissionTicketUseCase } from '../../../../application/use-cases/player/issue-learning-test-submission-ticket.use-case';
import { QUESTION_TYPE } from '../../../../domain/enums/question-type';
import { hashLearningSubmissionAnswers } from '../../../../application/use-cases/player/submit-learning-test.use-case';

describe('IssueLearningTestSubmissionTicketUseCase', () => {
  it('should_bind_ticket_to_opening_and_canonical_answer_snapshot', () => {
    const tickets = createTestTicketService();
    const useCase = new IssueLearningTestSubmissionTicketUseCase(tickets);
    const answers = [
      { questionId: 'q2', kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: 'b' },
      { questionId: 'q1', kind: QUESTION_TYPE.SINGLE_CHOICE, selectedOptionId: 'a' },
    ];

    const issued = useCase.execute({ openingId: 'opening-1', answers });
    const claims = tickets.verify(
      issued.ticket,
      {
        operationName: 'SUBMIT_TEST',
        resourceId: 'opening-1',
        payloadHash: hashLearningSubmissionAnswers('opening-1', [...answers].reverse()),
        principalKind: 'GUEST',
      },
      Date.now(),
    );

    expect(claims.operationName).toBe('SUBMIT_TEST');
    expect(claims.admissionDeadline - claims.issuedAt).toBe(12 * 60 * 60 * 1000);
  });
});
