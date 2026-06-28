import os
import urllib.request
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template

# Configure explicit paths for templates and static files relative to app.py
base_dir = os.path.dirname(os.path.abspath(__file__))
template_dir = os.path.join(base_dir, 'templates')
static_dir = os.path.join(base_dir, 'static')

app = Flask(__name__, template_folder=template_dir, static_folder=static_dir)

# Atom namespace for parser
ATOM_NAMESPACE = {'atom': 'http://www.w3.org/2005/Atom'}

def fetch_and_parse_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        # Fetch feed XML with User-Agent header
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
        
        # Parse XML
        root = ET.fromstring(xml_data)
        
        updates = []
        update_id_counter = 0
        
        # Find all <entry> tags
        entries = root.findall('atom:entry', ATOM_NAMESPACE)
        for entry in entries:
            # Extract date
            title_node = entry.find('atom:title', ATOM_NAMESPACE)
            date_str = title_node.text if title_node is not None else "Unknown Date"
            
            # Extract entry link (alternate URL)
            link_node = None
            for l in entry.findall('atom:link', ATOM_NAMESPACE):
                if l.get('rel') == 'alternate':
                    link_node = l
                    break
            if link_node is None:
                link_node = entry.find('atom:link', ATOM_NAMESPACE)
            url_str = link_node.get('href') if link_node is not None else ""
            
            # Extract content HTML
            content_node = entry.find('atom:content', ATOM_NAMESPACE)
            if content_node is None or not content_node.text:
                continue
                
            content_html = content_node.text
            
            # Parse HTML content with BeautifulSoup
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # Find all h3 tags, which represent update sections (e.g. <h3>Feature</h3>, <h3>Change</h3>)
            h3_tags = soup.find_all('h3')
            
            if not h3_tags:
                # If there are no h3 headers, treat the entire entry content as a single general update
                update_id_counter += 1
                text_content = soup.get_text().strip()
                updates.append({
                    'id': f"up_{update_id_counter}",
                    'date': date_str,
                    'type': 'General',
                    'html': str(soup),
                    'text': text_content,
                    'url': url_str
                })
            else:
                for h3 in h3_tags:
                    update_type = h3.get_text().strip()
                    
                    # Gather all sibling tags until the next <h3> tag
                    sibling_htmls = []
                    sibling = h3.next_sibling
                    while sibling and sibling.name != 'h3':
                        sibling_htmls.append(str(sibling))
                        sibling = sibling.next_sibling
                    
                    sub_content_html = "".join(sibling_htmls).strip()
                    sub_soup = BeautifulSoup(sub_content_html, 'html.parser')
                    update_text = sub_soup.get_text().strip()
                    
                    update_id_counter += 1
                    updates.append({
                        'id': f"up_{update_id_counter}",
                        'date': date_str,
                        'type': update_type,
                        'html': sub_content_html,
                        'text': update_text,
                        'url': url_str
                    })
                    
        return updates, None
    except Exception as e:
        return [], str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    updates, error = fetch_and_parse_feed()
    if error:
        return jsonify({'success': False, 'error': error}), 500
    return jsonify({'success': True, 'data': updates})

if __name__ == '__main__':
    # Running on local interface
    app.run(debug=True, host='127.0.0.1', port=5000)
