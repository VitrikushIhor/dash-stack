interface LearningOpeningObserver<T> {
  isMounted: () => boolean
  isActive: () => boolean
  onSuccess: (response: T) => void
  onFailure: (failure: unknown) => void
}

export function observeLearningOpening<T>(
  request: Promise<T>,
  observer: LearningOpeningObserver<T>
) {
  void request
    .then((response) => {
      if (observer.isMounted() && observer.isActive())
        observer.onSuccess(response)
    })
    .catch((error_: unknown) => {
      if (observer.isMounted() && observer.isActive())
        observer.onFailure(error_)
    })
}
