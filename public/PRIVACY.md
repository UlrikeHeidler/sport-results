# Cookie & Privacy Notice
## Data Collection & Storage
This application does not use analytics, advertising, or tracking technologies. It stores preferences in your browser and contacts sports-data providers directly to retrieve scores. Those requests necessarily disclose connection information (such as your IP address and standard request metadata) to the provider receiving the request.

### What We Store in Your Browser
The app uses browser **localStorage** to save preferences on your device:

- **Zoom level** - Your preferred display size
- **Selected leagues** - Which sports leagues you want to see
- **Refresh interval** - How often you want scores to update
- **Team visibility** - Your favorite teams and hidden teams

The app also uses a **cookie** named `openLigaDbEnabled` to remember whether you opted in to OpenLigaDB. This preference is saved for up to one year. OpenLigaDB access is disabled by default; enabling it allows the app to request 3. Liga, DEL, and DEL2 data. Turning it off prevents further OpenLigaDB requests. Other preferences remain in localStorage.

### Third-Party Data
**ESPN**: Most supported leagues use ESPN's public API. When the app fetches those leagues, your browser sends requests directly to ESPN. ESPN's handling of request data and its sports data is governed by ESPN's own terms and policies.

**OpenLigaDB**: 3. Liga, DEL, and DEL2 use the [OpenLigaDB API](https://www.openligadb.de/). Requests are made only when OpenLigaDB is enabled and one of those leagues is selected. At startup, the app makes one season-data request per selected OpenLigaDB league. Subsequent requests are limited to one per minute globally. OpenLigaDB data is made available under the Open Database License (ODbL) 1.0. OpenLigaDB's handling of request data is governed by its own policies.

Sports data is retrieved for display and may be cached temporarily in memory while the app is running. The app does not upload your settings, favorites, or browsing activity to either sports-data provider.

**No Tracking**: We do not use:
- Google Analytics or similar analytics tools
- Advertising or tracking pixels
- User profiling or behavioral tracking
- Social media tracking scripts

### Your Rights
You maintain full control over your data:
- **Access and portability**: Preferences are stored in your browser's localStorage; the OpenLigaDB opt-in is stored in a cookie
- **Deletion**: Clear app settings via the Settings menu, or remove the app's localStorage and cookie through your browser

### Questions?
This is an educational project with no commercial purpose. The app does not operate its own analytics or data-collection service.

For more information, see the License tab.
