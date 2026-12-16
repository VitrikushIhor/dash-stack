import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  InternalErrorException,
} from '../../../common/exceptions/domain.exception';
import { VOCAB_ERRORS } from '../constants/vocab-errors';

export class DeckNotFoundException extends NotFoundException {
  constructor(identifier: string) {
    super(VOCAB_ERRORS.DECK_NOT_FOUND(identifier));
  }
}

export class DeckAccessForbiddenException extends ForbiddenException {
  constructor(message = VOCAB_ERRORS.DECK_FORBIDDEN) {
    super(message);
  }
}

export class DeckPublishInvalidException extends BadRequestException {
  constructor(cardCount: number) {
    super(VOCAB_ERRORS.DECK_PUBLISH_MIN_CARDS(cardCount));
  }
}

export class DeckLifecycleInvalidTransitionException extends ConflictException {
  constructor(from: string, to: string) {
    super(VOCAB_ERRORS.DECK_LIFECYCLE_INVALID_TRANSITION(from, to));
  }
}

export class FlashcardNotFoundException extends NotFoundException {
  constructor(cardId: string) {
    super(VOCAB_ERRORS.FLASHCARD_NOT_FOUND(cardId));
  }
}

export class InvalidDeckDataException extends BadRequestException {
  constructor(message: string) {
    super(message);
  }
}

export class InvalidFlashcardDataException extends BadRequestException {
  constructor(message: string) {
    super(message);
  }
}

export class FlashcardNotInDeckException extends BadRequestException {
  constructor(cardId: string, deckId: string) {
    super(VOCAB_ERRORS.FLASHCARD_NOT_IN_DECK(cardId, deckId));
  }
}

export class InvalidVocabProgressDataException extends BadRequestException {
  constructor(reason: string) {
    super(VOCAB_ERRORS.INVALID_PROGRESS_DATA(reason));
  }
}

export class PersonalizedStudyFilterAuthRequiredException extends UnauthorizedException {
  constructor() {
    super(VOCAB_ERRORS.PERSONALIZED_STUDY_FILTER_AUTH_REQUIRED);
  }
}

export class DeckEditorFlashcardsMissingException extends InternalErrorException {
  constructor() {
    super(VOCAB_ERRORS.DECK_EDITOR_FLASHCARDS_REQUIRED);
  }
}

export class DeckEditorStaleRevisionException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.DECK_EDITOR_STALE_REVISION);
  }
}

export class DeckEditorOperationConflictException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.DECK_EDITOR_OPERATION_CONFLICT);
  }
}

export class VocabProgressConflictException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.PROGRESS_WRITE_CONFLICT);
  }
}

export class StudyAttemptConflictException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.STUDY_ATTEMPT_CONFLICT);
  }
}

export class ImportReceiptConflictException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.IMPORT_RECEIPT_CONFLICT);
  }
}

export class VocabImportConflictException extends ConflictException {
  constructor() {
    super(VOCAB_ERRORS.IMPORT_WRITE_CONFLICT);
  }
}

export class DeckExportLimitExceededException extends BadRequestException {
  constructor() {
    super(VOCAB_ERRORS.EXPORT_LIMIT_EXCEEDED);
  }
}

export class VocabImportPayloadTooLargeException extends BadRequestException {
  constructor() {
    super(VOCAB_ERRORS.IMPORT_PAYLOAD_TOO_LARGE);
  }
}

export class VocabImportCardLimitExceededException extends BadRequestException {
  constructor() {
    super(VOCAB_ERRORS.IMPORT_CARD_LIMIT_EXCEEDED);
  }
}
