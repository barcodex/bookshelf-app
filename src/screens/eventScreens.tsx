import { EventSection, exhibitionsSection, lecturesSection, theatreSection } from '../utils/eventSections';
import AddEventScreen from './AddEventScreen';
import EventsSearchScreen from './EventsSearchScreen';
import EventsTimelineScreen from './EventsTimelineScreen';
import { ExhibitionsRatingScreen, LecturesRatingScreen, TheatreRatingScreen } from './ratingScreens';

// Вкладки раздела-событий: те же экраны и лестница рейтинга, привязанные к своему разделу
function makeEventScreens(section: EventSection, Ranking: React.ComponentType) {
  return {
    Timeline: () => <EventsTimelineScreen section={section} />,
    Add: () => <AddEventScreen section={section} />,
    Search: () => <EventsSearchScreen section={section} />,
    Ranking,
  };
}

export const theatreScreens = makeEventScreens(theatreSection, TheatreRatingScreen);
export const exhibitionsScreens = makeEventScreens(exhibitionsSection, ExhibitionsRatingScreen);
export const lecturesScreens = makeEventScreens(lecturesSection, LecturesRatingScreen);
