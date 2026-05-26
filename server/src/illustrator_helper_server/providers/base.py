from __future__ import annotations

from abc import ABC, abstractmethod

from illustrator_helper_server.models import PlannerRequest, PlannerResponse


class AiPlannerProvider(ABC):
    @abstractmethod
    def plan(self, request: PlannerRequest) -> PlannerResponse:
        raise NotImplementedError

